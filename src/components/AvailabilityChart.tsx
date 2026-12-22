"use client";

import { useMemo } from "react";
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Layers, Sparkles, X } from "lucide-react";
import type {
  Incident,
  IncidentPoint10s,
  TimeseriesPoint1m,
} from "@/lib/types";
import { formatExact, formatStores } from "@/lib/analytics-engine";

interface AvailabilityChartProps {
  data1m: TimeseriesPoint1m[];
  selectedDate: string;
  hourRange: [number, number];
  granularity: "1m" | "10m" | "1h";
  onGranularityChange: (g: "1m" | "10m" | "1h") => void;
  showBaseline: boolean;
  onToggleBaseline: () => void;
  activeIncident: Incident | null;
  incidentPoints10s: IncidentPoint10s[] | null;
  onClearIncident: () => void;
}

interface ChartDatum {
  label: string;
  fullTime: string;
  value: number;
  baseline: number;
  deltaPct: number;
  isAnomaly: boolean;
}

export function AvailabilityChart({
  data1m,
  selectedDate,
  hourRange,
  granularity,
  onGranularityChange,
  showBaseline,
  onToggleBaseline,
  activeIncident,
  incidentPoints10s,
  onClearIncident,
}: AvailabilityChartProps) {
  const is10sMode = Boolean(activeIncident && incidentPoints10s?.length);

  const chartData = useMemo<ChartDatum[]>(() => {
    if (is10sMode && incidentPoints10s) {
      return incidentPoints10s.map((pt) => {
        const dp =
          pt.b > 0 ? Number((((pt.v - pt.b) / pt.b) * 100).toFixed(1)) : 0;
        return {
          label: pt.label.slice(0, 5),
          fullTime: pt.t.replace("T", " "),
          value: pt.v,
          baseline: pt.b,
          deltaPct: dp,
          isAnomaly: dp <= -25,
        };
      });
    }

    const filtered = data1m.filter((pt) => {
      const d = pt.t.slice(0, 10);
      const h = Number(pt.t.slice(11, 13));
      if (selectedDate !== "ALL" && d !== selectedDate) return false;
      return h >= hourRange[0] && h <= hourRange[1];
    });

    // Auto-downsample if viewing all 11 days at 1m so chart stays buttery smooth
    const effectiveGran =
      selectedDate === "ALL" && granularity === "1m" ? "10m" : granularity;

    if (effectiveGran === "1m") {
      return filtered.map((pt) => ({
        label: pt.t.slice(11, 16),
        fullTime: pt.t.replace("T", " "),
        value: pt.v,
        baseline: pt.b,
        deltaPct: pt.dp,
        isAnomaly: pt.a === 1,
      }));
    }

    const bucketMinutes = effectiveGran === "10m" ? 10 : 60;
    const buckets = new Map<
      string,
      { sumV: number; minV: number; sumB: number; count: number; hasAnom: boolean; label: string; full: string }
    >();

    for (const pt of filtered) {
      const datePart = pt.t.slice(0, 10);
      const hh = pt.t.slice(11, 13);
      const mm = Number(pt.t.slice(14, 16));
      const bMin =
        bucketMinutes === 60
          ? "00"
          : String(Math.floor(mm / bucketMinutes) * bucketMinutes).padStart(
              2,
              "0"
            );
      const key = `${datePart}T${hh}:${bMin}`;
      const existing = buckets.get(key);
      if (!existing) {
        buckets.set(key, {
          sumV: pt.v,
          minV: pt.min,
          sumB: pt.b,
          count: 1,
          hasAnom: pt.a === 1,
          label:
            selectedDate === "ALL"
              ? `${datePart.slice(8, 10)}/02 ${hh}:${bMin}`
              : `${hh}:${bMin}`,
          full: `${datePart} ${hh}:${bMin}`,
        });
      } else {
        existing.sumV += pt.v;
        existing.minV = Math.min(existing.minV, pt.min);
        existing.sumB += pt.b;
        existing.count += 1;
        if (pt.a === 1) existing.hasAnom = true;
      }
    }

    return Array.from(buckets.values()).map((b) => {
      const avgV = Math.round(b.sumV / b.count);
      const avgB = Math.round(b.sumB / b.count);
      const dp = avgB > 0 ? Number((((avgV - avgB) / avgB) * 100).toFixed(1)) : 0;
      return {
        label: b.label,
        fullTime: b.full,
        value: avgV,
        baseline: avgB,
        deltaPct: dp,
        isAnomaly: b.hasAnom || dp <= -25,
      };
    });
  }, [data1m, selectedDate, hourRange, granularity, is10sMode, incidentPoints10s]);

  // Find lowest anomaly point to mark on chart
  const worstPoint = useMemo(() => {
    let worst: ChartDatum | null = null;
    for (const d of chartData) {
      if (d.isAnomaly && (!worst || d.deltaPct < worst.deltaPct)) {
        worst = d;
      }
    }
    return worst;
  }, [chartData]);

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-white">
              {is10sMode && activeIncident
                ? `Zoom 10s · ${activeIncident.id}: ${activeIncident.title}`
                : "Evolución de Tiendas Visibles vs. Baseline Esperado"}
            </h2>
            {is10sMode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-400 border border-rose-500/30">
                <Sparkles className="h-3 w-3" /> Alta resolución (10s)
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {is10sMode && activeIncident
              ? `Ventana ±20 min alrededor del incidente (${activeIncident.start.replace("T", " ")} → ${activeIncident.end.slice(11)}) · Mínimo: ${formatExact(activeIncident.minVisibleStores)}`
              : `Métrica SignalFx: synthetic_monitoring_visible_stores · ${
                  selectedDate === "ALL" ? "Todos los días (1–11 Feb)" : selectedDate
                } · ${String(hourRange[0]).padStart(2, "0")}:00–${String(hourRange[1]).padStart(2, "0")}:59`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {is10sMode ? (
            <button
              onClick={onClearIncident}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Salir del zoom 10s
            </button>
          ) : (
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0b0f19] p-0.5 text-xs">
              {(["1m", "10m", "1h"] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => onGranularityChange(g)}
                  disabled={selectedDate === "ALL" && g === "1m"}
                  title={
                    selectedDate === "ALL" && g === "1m"
                      ? "Selecciona un día específico para ver 1 min exacto"
                      : ""
                  }
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    (selectedDate === "ALL" && granularity === "1m" && g === "10m") ||
                    granularity === g
                      ? "bg-[#ff441f] text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={onToggleBaseline}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              showBaseline
                ? "border-sky-500/40 bg-sky-500/10 text-sky-300"
                : "border-slate-800 bg-[#0b0f19] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Baseline 1-min
          </button>
        </div>
      </div>

      <div className="mt-4 h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
          >
            <defs>
              <linearGradient id="rappiAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ff441f" stopOpacity={0.38} />
                <stop offset="95%" stopColor="#ff441f" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#1e293b"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              minTickGap={36}
            />
            <YAxis
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => formatStores(v)}
              width={56}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0].payload as ChartDatum;
                return (
                  <div className="rounded-xl border border-slate-700 bg-[#0f172a]/95 p-3 shadow-2xl backdrop-blur">
                    <p className="text-xs font-semibold text-slate-300">
                      {d.fullTime} (GMT-5)
                    </p>
                    <div className="mt-2 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-5">
                        <span className="text-slate-400">Tiendas visibles:</span>
                        <span className="font-mono font-bold text-[#ff6b4a]">
                          {formatExact(d.value)}
                        </span>
                      </div>
                      {showBaseline && (
                        <div className="flex items-center justify-between gap-5">
                          <span className="text-slate-400">Baseline esperado:</span>
                          <span className="font-mono text-sky-300">
                            {formatExact(d.baseline)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-5 border-t border-slate-800 pt-1">
                        <span className="text-slate-400">Desviación:</span>
                        <span
                          className={`font-mono font-semibold ${
                            d.deltaPct <= -25
                              ? "text-rose-400"
                              : d.deltaPct >= 10
                              ? "text-emerald-400"
                              : "text-slate-200"
                          }`}
                        >
                          {d.deltaPct > 0 ? `+${d.deltaPct}%` : `${d.deltaPct}%`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              name="Tiendas visibles"
              stroke="#ff441f"
              strokeWidth={2}
              fill="url(#rappiAreaGrad)"
              isAnimationActive={false}
            />
            {showBaseline && (
              <Line
                type="monotone"
                dataKey="baseline"
                name="Baseline 1-min"
                stroke="#38bdf8"
                strokeWidth={1.75}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
            {worstPoint && (
              <ReferenceDot
                x={worstPoint.label}
                y={worstPoint.value}
                r={6}
                fill="#f43f5e"
                stroke="#ffffff"
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff441f]" />
            Tiendas visibles reales
          </span>
          {showBaseline && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-sky-400" />
              Mediana histórica (baseline 1-min)
            </span>
          )}
          {worstPoint && (
            <span className="inline-flex items-center gap-1.5 text-rose-400">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white/50" />
              Peor caída en vista: {worstPoint.deltaPct}% ({worstPoint.fullTime.slice(5)})
            </span>
          )}
        </div>
        <span>{chartData.length.toLocaleString("es-CO")} puntos graficados</span>
      </div>
    </div>
  );
}
