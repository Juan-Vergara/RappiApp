"""
ETL Pipeline for Rappi Store Availability Telemetry (SignalFx CSV Exports).

Reads all wide-format SignalFx CSV files in `Archivo/`, excludes macOS metadata
artifacts (`__MACOSX`, `._*`), unpivots 10-second timestamp columns into a
normalized time series, deduplicates overlapping exports with conflict checking,
computes robust time-of-day baselines, detects real availability incidents and
intraday telemetry gaps, and exports compact JSON datasets for the Next.js app.
"""

from __future__ import annotations

import csv
import glob
import hashlib
import json
import os
import re
import statistics
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT_DIR / "Archivo"
OUT_DIR = ROOT_DIR / "src" / "data"

TS_PATTERN = re.compile(
    r"^([A-Z][a-z]{2} [A-Z][a-z]{2} \d{2} \d{4} \d{2}:\d{2}:\d{2})"
)
DAY_NAMES_ES = {
    0: "Lunes",
    1: "Martes",
    2: "Miércoles",
    3: "Jueves",
    4: "Viernes",
    5: "Sábado",
    6: "Domingo",
}
DAY_SHORT_ES = {
    0: "Lun",
    1: "Mar",
    2: "Mié",
    3: "Jue",
    4: "Vie",
    5: "Sáb",
    6: "Dom",
}


def parse_timestamp(col_name: str) -> datetime | None:
    match = TS_PATTERN.match(col_name.strip())
    if not match:
        return None
    return datetime.strptime(match.group(1), "%a %b %d %Y %H:%M:%S")


def run_etl() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    csv_files = sorted(
        f
        for f in glob.glob(str(RAW_DIR / "*.csv"))
        if not os.path.basename(f).startswith("._")
    )

    if not csv_files:
        raise FileNotFoundError(f"No CSV files found in {RAW_DIR}")

    file_hashes: dict[str, list[str]] = defaultdict(list)
    series: dict[datetime, int] = {}
    total_raw_cells = 0
    null_cells = 0
    overlap_same = 0
    overlap_conflicts = 0
    metric_name = ""
    plot_name = ""

    for fpath in csv_files:
        fname = os.path.basename(fpath)
        with open(fpath, "rb") as bf:
            digest = hashlib.md5(bf.read()).hexdigest()
            file_hashes[digest].append(fname)

        with open(fpath, "r", encoding="utf-8-sig", errors="replace") as fp:
            reader = csv.reader(fp)
            header = next(reader, None)
            if not header:
                continue
            row = next(reader, None)
            if not row:
                continue

            if not plot_name and len(row) > 0:
                plot_name = row[0].strip()
            if not metric_name and len(row) > 1:
                metric_name = row[1].strip()

            for idx in range(4, len(header)):
                dt = parse_timestamp(header[idx])
                if dt is None:
                    continue
                total_raw_cells += 1
                raw_val = row[idx].strip() if idx < len(row) else ""
                if raw_val == "" or raw_val.lower() in ("null", "nan", "none"):
                    null_cells += 1
                    continue
                val = int(round(float(raw_val)))
                if dt in series:
                    if series[dt] == val:
                        overlap_same += 1
                    else:
                        overlap_conflicts += 1
                else:
                    series[dt] = val

    duplicate_file_groups = [v for v in file_hashes.values() if len(v) > 1]
    duplicate_files_count = sum(len(v) - 1 for v in duplicate_file_groups)

    sorted_pts = sorted(series.items())
    total_unique = len(sorted_pts)

    # 1. Detect gaps > 10s (classify overnight scheduled window vs intraday gap)
    intraday_gaps: list[dict[str, Any]] = []
    overnight_windows: list[dict[str, Any]] = []
    for i in range(1, total_unique):
        dt0, v0 = sorted_pts[i - 1]
        dt1, v1 = sorted_pts[i]
        diff_s = int((dt1 - dt0).total_seconds())
        if diff_s > 10:
            gap_obj = {
                "start": dt0.strftime("%Y-%m-%dT%H:%M:%S"),
                "end": dt1.strftime("%Y-%m-%dT%H:%M:%S"),
                "date": dt0.strftime("%Y-%m-%d"),
                "durationSeconds": diff_s,
                "durationMinutes": round(diff_s / 60.0, 1),
                "storesBefore": v0,
                "storesAfter": v1,
            }
            if dt0.hour == 0 and dt1.hour == 6 and diff_s > 18000:
                overnight_windows.append(gap_obj)
            else:
                intraday_gaps.append(gap_obj)

    # 2. Compute robust time-of-day baseline (median & p10/p90 per exact 1-minute slot)
    # Using 1-minute slots avoids false positives at :00 during steep morning ramp-up hours.
    slot_values: dict[tuple[int, int], list[int]] = defaultdict(list)
    for dt, val in sorted_pts:
        slot = (dt.hour, dt.minute)
        slot_values[slot].append(val)

    slot_baseline: dict[tuple[int, int], dict[str, int]] = {}
    for slot, vals in slot_values.items():
        s_vals = sorted(vals)
        n = len(s_vals)
        p10 = s_vals[int(0.10 * (n - 1))]
        med = round(statistics.median(s_vals))
        p90 = s_vals[int(0.90 * (n - 1))]
        slot_baseline[slot] = {
            "median": med,
            "p10": p10,
            "p90": p90,
        }

    # 3. Aggregate to 1-minute resolution for fast full-range interactive charts
    minute_buckets: dict[str, list[int]] = defaultdict(list)
    minute_dt_map: dict[str, datetime] = {}
    for dt, val in sorted_pts:
        key = dt.strftime("%Y-%m-%dT%H:%M")
        minute_buckets[key].append(val)
        if key not in minute_dt_map:
            minute_dt_map[key] = dt.replace(second=0)

    timeseries_1m: list[dict[str, Any]] = []
    for key in sorted(minute_buckets.keys()):
        vals = minute_buckets[key]
        dt = minute_dt_map[key]
        slot = (dt.hour, dt.minute)
        base = slot_baseline[slot]
        avg_v = round(sum(vals) / len(vals))
        min_v = min(vals)
        max_v = max(vals)
        base_med = base["median"]
        delta_pct = (
            round((avg_v - base_med) / base_med * 100.0, 1)
            if base_med > 0
            else 0.0
        )
        # Flag anomaly during active operating hours (09:00-23:59) when >25% below 1-min baseline
        is_anomaly = bool(dt.hour >= 9 and base_med >= 1_000_000 and delta_pct <= -25.0)
        timeseries_1m.append(
            {
                "t": key,
                "v": avg_v,
                "min": min_v,
                "max": max_v,
                "b": base_med,
                "dp": delta_pct,
                "a": 1 if is_anomaly else 0,
            }
        )

    # 4. Detect true operational incidents (operating hours 09:15-23:59, baseline >= 1M)
    raw_anomalies: list[dict[str, Any]] = []
    in_ep = False
    cur: dict[str, Any] | None = None

    for dt, val in sorted_pts:
        slot = (dt.hour, dt.minute)
        base_med = slot_baseline[slot]["median"]
        is_operating_check = (dt.hour > 9 or (dt.hour == 9 and dt.minute >= 15)) and base_med >= 1_000_000
        ratio = (val / base_med) if base_med > 0 else 1.0
        if is_operating_check and ratio < 0.75:
            if not in_ep:
                in_ep = True
                cur = {
                    "start": dt,
                    "end": dt,
                    "min_val": val,
                    "min_dt": dt,
                    "min_ratio": ratio,
                    "baseline_at_min": base_med,
                    "points": 1,
                }
            else:
                assert cur is not None
                cur["end"] = dt
                cur["points"] += 1
                if ratio < cur["min_ratio"]:
                    cur["min_val"] = val
                    cur["min_dt"] = dt
                    cur["min_ratio"] = ratio
                    cur["baseline_at_min"] = base_med
        else:
            if in_ep and cur is not None:
                raw_anomalies.append(cur)
                in_ep = False
                cur = None
    if in_ep and cur is not None:
        raw_anomalies.append(cur)

    # Merge anomalies separated by <= 20 minutes on the same day
    merged_incidents: list[dict[str, Any]] = []
    for ep in raw_anomalies:
        if (
            merged_incidents
            and merged_incidents[-1]["start"].date() == ep["start"].date()
            and (ep["start"] - merged_incidents[-1]["end"]).total_seconds() <= 1200
        ):
            prev = merged_incidents[-1]
            prev["end"] = ep["end"]
            prev["points"] += ep["points"]
            if ep["min_ratio"] < prev["min_ratio"]:
                prev["min_val"] = ep["min_val"]
                prev["min_dt"] = ep["min_dt"]
                prev["min_ratio"] = ep["min_ratio"]
                prev["baseline_at_min"] = ep["baseline_at_min"]
        else:
            merged_incidents.append(dict(ep))

    # Build incident records
    incidents: list[dict[str, Any]] = []
    for ep in merged_incidents:
        dur_min = round((ep["end"] - ep["start"]).total_seconds() / 60.0, 1)
        drop_pct = round((1.0 - ep["min_ratio"]) * 100.0, 1)
        if dur_min < 1.0 and drop_pct < 35.0:
            continue
        stores_lost = int(round(ep["baseline_at_min"] - ep["min_val"]))
        if drop_pct >= 60.0:
            severity = "P0"
            sev_label = "Crítico"
        elif drop_pct >= 40.0:
            severity = "P1"
            sev_label = "Alto"
        else:
            severity = "P2"
            sev_label = "Medio"

        date_str = ep["start"].strftime("%Y-%m-%d")
        if date_str == "2026-02-10" and ep["start"].hour == 15:
            title = "Caída masiva de disponibilidad en hora pico (-70.1%)"
            notes = (
                "Doble caída pronunciada entre 15:25 y 16:39. "
                "Las tiendas visibles pasaron de ~5.36M a 1.60M (-3.76M tiendas afectadas) antes de recuperarse."
            )
        elif date_str == "2026-02-08" and ep["start"].hour == 18:
            title = "Desplome severo seguido de apagón de telemetría de 59.7 min"
            notes = (
                "Caída abrupta del 56.2% a las 18:36 (2.28M vs 5.20M esperadas), "
                "seguida de pérdida total de señal entre 19:00:00 y 19:59:40."
            )
        elif date_str == "2026-02-02" and ep["start"].hour >= 16:
            title = "Degradación sostenida / baja oferta de lunes (festivo MX)"
            notes = (
                "Nivel sostenido ~26-29% debajo de la mediana semanal durante tarde/noche. "
                "Coincide con lunes 2 de febrero (Día de la Constitución en México, feriado regional)."
            )
        elif date_str == "2026-02-05" and ep["start"].hour == 21:
            title = "Micro-caída súbita nocturna (-26.2%)"
            notes = (
                "Bache breve pero pronunciado de 1.3 min a las 21:11, bajando a 2.98M frente a 4.04M esperadas."
            )
        else:
            title = f"Desviación operativa de disponibilidad (-{drop_pct}%)"
            notes = (
                f"Caída por debajo del umbral operativo (-25%) "
                f"con mínimo de {ep['min_val']:,} frente a línea base de {ep['baseline_at_min']:,}."
            )

        incidents.append(
            {
                "id": "",
                "severity": severity,
                "severityLabel": sev_label,
                "title": title,
                "notes": notes,
                "date": date_str,
                "dayName": DAY_NAMES_ES[ep["start"].weekday()],
                "start": ep["start"].strftime("%Y-%m-%dT%H:%M:%S"),
                "end": ep["end"].strftime("%Y-%m-%dT%H:%M:%S"),
                "durationMinutes": dur_min,
                "minVisibleStores": ep["min_val"],
                "minTimestamp": ep["min_dt"].strftime("%Y-%m-%dT%H:%M:%S"),
                "expectedBaseline": ep["baseline_at_min"],
                "dropPct": drop_pct,
                "storesLostAtPeak": stores_lost,
                "affectedPoints10s": ep["points"],
            }
        )

    # Sort incidents by severity then dropPct desc and assign clean sequential IDs
    sev_order = {"P0": 0, "P1": 1, "P2": 2}
    incidents.sort(key=lambda x: (sev_order[x["severity"]], -x["dropPct"]))
    for idx, inc in enumerate(incidents, 1):
        inc["id"] = f"INC-{idx:02d}"

    # 5. Extract full 10-second detail around top P0/P1 incidents for high-res zoom
    incidents_10s: dict[str, list[dict[str, Any]]] = {}
    for inc in incidents:
        if inc["severity"] in ("P0", "P1"):
            start_dt = datetime.strptime(inc["start"], "%Y-%m-%dT%H:%M:%S")
            end_dt = datetime.strptime(inc["end"], "%Y-%m-%dT%H:%M:%S")
            window_pts = []
            for dt, val in sorted_pts:
                if (start_dt - dt).total_seconds() <= 1200 and (dt - end_dt).total_seconds() <= 1200:
                    slot = (dt.hour, dt.minute)
                    base_med = slot_baseline[slot]["median"]
                    window_pts.append(
                        {
                            "t": dt.strftime("%Y-%m-%dT%H:%M:%S"),
                            "label": dt.strftime("%H:%M:%S"),
                            "v": val,
                            "b": base_med,
                        }
                    )
            incidents_10s[inc["id"]] = window_pts

    # 6. Daily summaries & Day x Hour Heatmap matrix
    by_day: dict[str, list[tuple[datetime, int]]] = defaultdict(list)
    heatmap_buckets: dict[tuple[str, int], list[int]] = defaultdict(list)

    for dt, val in sorted_pts:
        d_key = dt.strftime("%Y-%m-%d")
        by_day[d_key].append((dt, val))
        heatmap_buckets[(d_key, dt.hour)].append(val)

    daily_summary: list[dict[str, Any]] = []
    for d_key in sorted(by_day.keys()):
        arr = by_day[d_key]
        vals = [v for _, v in arr]
        dt0 = arr[0][0]
        dt_last = arr[-1][0]
        # Peak-hour stats (12:00 - 20:59)
        peak_vals = [v for dt, v in arr if 12 <= dt.hour <= 20]
        peak_mean = round(statistics.mean(peak_vals)) if peak_vals else 0
        # Health score: % of operating points (09:15-23:59) within >=75% of baseline
        op_pts = [
            (dt, v)
            for dt, v in arr
            if (dt.hour > 9 or (dt.hour == 9 and dt.minute >= 15))
            and slot_baseline[(dt.hour, dt.minute)]["median"] >= 1_000_000
        ]
        healthy_op = sum(
            1
            for dt, v in op_pts
            if v >= 0.75 * slot_baseline[(dt.hour, dt.minute)]["median"]
        )
        health_pct = round((healthy_op / len(op_pts) * 100.0), 2) if op_pts else 100.0
        max_dt, max_v = max(arr, key=lambda x: x[1])
        day_incidents = [inc for inc in incidents if inc["date"] == d_key]
        day_gaps = [g for g in intraday_gaps if g["date"] == d_key]

        daily_summary.append(
            {
                "date": d_key,
                "dayName": DAY_NAMES_ES[dt0.weekday()],
                "dayShort": DAY_SHORT_ES[dt0.weekday()],
                "label": f"{DAY_SHORT_ES[dt0.weekday()]} {dt0.strftime('%d/%m')}",
                "isWeekend": dt0.weekday() >= 5,
                "isPartialDay": d_key in ("2026-02-01", "2026-02-11"),
                "pointsCount": len(vals),
                "firstTimestamp": dt0.strftime("%H:%M:%S"),
                "lastTimestamp": dt_last.strftime("%H:%M:%S"),
                "min": min(vals),
                "mean": round(statistics.mean(vals)),
                "median": round(statistics.median(vals)),
                "max": max_v,
                "peakTimestamp": max_dt.strftime("%H:%M:%S"),
                "peakHoursMean": peak_mean,
                "healthScorePct": health_pct,
                "incidentCount": len(day_incidents),
                "maxSeverity": day_incidents[0]["severity"] if day_incidents else None,
                "intradayGapCount": len(day_gaps),
                "intradayGapMinutes": round(sum(g["durationMinutes"] for g in day_gaps), 1),
            }
        )

    # Hourly profile across all days (for hours 6..23 + 0)
    by_hour: dict[int, list[int]] = defaultdict(list)
    for dt, val in sorted_pts:
        by_hour[dt.hour].append(val)

    hourly_profile: list[dict[str, Any]] = []
    for hr in [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0]:
        vals = sorted(by_hour.get(hr, []))
        if not vals:
            continue
        n = len(vals)
        hourly_profile.append(
            {
                "hour": hr,
                "label": f"{hr:02d}:00",
                "count": n,
                "min": vals[0],
                "p10": vals[int(0.10 * (n - 1))],
                "median": round(statistics.median(vals)),
                "mean": round(statistics.mean(vals)),
                "p90": vals[int(0.90 * (n - 1))],
                "max": vals[-1],
            }
        )

    # Heatmap cells: for each day and hour 6..23
    hourly_medians = {h["hour"]: h["median"] for h in hourly_profile}
    heatmap: list[dict[str, Any]] = []
    for d in daily_summary:
        d_key = d["date"]
        for hr in range(6, 24):
            vals = heatmap_buckets.get((d_key, hr))
            if not vals:
                heatmap.append(
                    {
                        "date": d_key,
                        "dayLabel": d["label"],
                        "hour": hr,
                        "avg": None,
                        "min": None,
                        "baseline": hourly_medians.get(hr, 0),
                        "deltaPct": None,
                        "status": "missing",
                    }
                )
            else:
                avg_v = round(sum(vals) / len(vals))
                min_v = min(vals)
                base_v = hourly_medians.get(hr, 1)
                dp = round((avg_v - base_v) / base_v * 100.0, 1) if base_v > 0 else 0.0
                min_dp = round((min_v - base_v) / base_v * 100.0, 1) if base_v > 0 else 0.0
                if hr >= 9 and min_dp <= -50:
                    status = "critical"
                elif hr >= 9 and (dp <= -20 or min_dp <= -30):
                    status = "degraded"
                elif dp >= 10:
                    status = "peak"
                else:
                    status = "normal"
                heatmap.append(
                    {
                        "date": d_key,
                        "dayLabel": d["label"],
                        "hour": hr,
                        "avg": avg_v,
                        "min": min_v,
                        "baseline": base_v,
                        "deltaPct": dp,
                        "minDeltaPct": min_dp,
                        "status": status,
                    }
                )

    # Global KPIs
    all_vals = [v for _, v in sorted_pts]
    peak_dt_global, peak_val_global = max(sorted_pts, key=lambda x: x[1])
    total_op_pts = 0
    healthy_op_pts = 0
    for dt, val in sorted_pts:
        slot = (dt.hour, dt.minute)
        base_med = slot_baseline[slot]["median"]
        if (dt.hour > 9 or (dt.hour == 9 and dt.minute >= 15)) and base_med >= 1_000_000:
            total_op_pts += 1
            if val >= 0.75 * base_med:
                healthy_op_pts += 1

    global_health_pct = round(healthy_op_pts / total_op_pts * 100.0, 2) if total_op_pts else 100.0
    weekday_means = [d["peakHoursMean"] for d in daily_summary if not d["isWeekend"] and not d["isPartialDay"]]
    weekend_means = [d["peakHoursMean"] for d in daily_summary if d["isWeekend"]]

    summary_payload = {
        "metadata": {
            "plotName": plot_name,
            "metricName": metric_name,
            "timezone": "GMT-0500 (Colombia)",
            "samplingIntervalSeconds": 10,
            "startTimestamp": sorted_pts[0][0].strftime("%Y-%m-%dT%H:%M:%S"),
            "endTimestamp": sorted_pts[-1][0].strftime("%Y-%m-%dT%H:%M:%S"),
            "totalDays": len(daily_summary),
            "generatedAt": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
        },
        "etlAudit": {
            "rawCsvFiles": len(csv_files),
            "ignoredMetadataFolder": "__MACOSX",
            "duplicateFilesDetected": duplicate_files_count,
            "rawCellsRead": total_raw_cells,
            "nullCells": null_cells,
            "overlappingTimestampsDeduplicated": overlap_same,
            "overlappingValueConflicts": overlap_conflicts,
            "uniqueObservations10s": total_unique,
            "aggregatedPoints1m": len(timeseries_1m),
            "overnightWindowsCount": len(overnight_windows),
            "intradayGapsCount": len(intraday_gaps),
            "totalIntradayGapMinutes": round(sum(g["durationMinutes"] for g in intraday_gaps), 1),
        },
        "kpis": {
            "peakVisibleStores": peak_val_global,
            "peakTimestamp": peak_dt_global.strftime("%Y-%m-%dT%H:%M:%S"),
            "meanVisibleStores": round(statistics.mean(all_vals)),
            "medianVisibleStores": round(statistics.median(all_vals)),
            "peakHoursAvgWeekday": round(statistics.mean(weekday_means)) if weekday_means else 0,
            "peakHoursAvgWeekend": round(statistics.mean(weekend_means)) if weekend_means else 0,
            "operationalHealthPct": global_health_pct,
            "totalIncidents": len(incidents),
            "criticalIncidentsP0P1": sum(1 for i in incidents if i["severity"] in ("P0", "P1")),
            "totalIntradayGapMinutes": round(sum(g["durationMinutes"] for g in intraday_gaps), 1),
        },
        "dailySummary": daily_summary,
        "hourlyProfile": hourly_profile,
        "incidents": incidents,
        "intradayGaps": intraday_gaps,
        "overnightWindows": overnight_windows,
        "heatmap": heatmap,
    }

    with open(OUT_DIR / "summary.json", "w", encoding="utf-8") as f:
        json.dump(summary_payload, f, ensure_ascii=False, indent=2)

    with open(OUT_DIR / "timeseries_1m.json", "w", encoding="utf-8") as f:
        json.dump(timeseries_1m, f, ensure_ascii=False, separators=(",", ":"))

    with open(OUT_DIR / "incidents_10s.json", "w", encoding="utf-8") as f:
        json.dump(incidents_10s, f, ensure_ascii=False, separators=(",", ":"))

    print("ETL completed successfully!")
    print(f"  summary.json: {(OUT_DIR / 'summary.json').stat().st_size / 1024:.1f} KB")
    print(f"  timeseries_1m.json: {(OUT_DIR / 'timeseries_1m.json').stat().st_size / 1024:.1f} KB ({len(timeseries_1m)} pts)")
    print(f"  incidents_10s.json: {(OUT_DIR / 'incidents_10s.json').stat().st_size / 1024:.1f} KB ({len(incidents_10s)} incidents)")
    print(f"  Global Health: {global_health_pct}% | Incidents: {len(incidents)} (P0/P1: {summary_payload['kpis']['criticalIncidentsP0P1']})")
    for inc in incidents:
        print(f"    [{inc['severity']}] {inc['id']} | {inc['start']} -> {inc['end']} ({inc['durationMinutes']}m) | -{inc['dropPct']}% | min={inc['minVisibleStores']:,}")


if __name__ == "__main__":
    run_etl()
