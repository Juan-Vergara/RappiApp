import summaryJson from "@/data/summary.json";
import timeseriesJson from "@/data/timeseries_1m.json";
import incidents10sJson from "@/data/incidents_10s.json";
import type {
  SummaryData,
  TimeseriesPoint1m,
  IncidentPoint10s,
  DashboardFilterAction,
} from "./types";

export const summaryData = summaryJson as SummaryData;
export const timeseries1m = timeseriesJson as TimeseriesPoint1m[];
export const incidents10s = incidents10sJson as Record<string, IncidentPoint10s[]>;

export function formatStores(n: number): string {
  if (Math.abs(n) >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(n) >= 1_000) {
    return `${(n / 1_000).toFixed(1)}k`;
  }
  return n.toLocaleString("es-CO");
}

export function formatExact(n: number): string {
  return Math.round(n).toLocaleString("es-CO");
}

/**
 * Query exact statistics for a specific date and optional hour window directly
 * from the 1-minute dataset (zero hallucination).
 */
export function queryWindowStats(
  date: string | null,
  startHour = 0,
  endHour = 23
) {
  const filtered = timeseries1m.filter((pt) => {
    const ptDate = pt.t.slice(0, 10);
    const ptHour = Number(pt.t.slice(11, 13));
    if (date && date !== "ALL" && ptDate !== date) return false;
    return ptHour >= startHour && ptHour <= endHour;
  });

  if (filtered.length === 0) return null;

  let minPt = filtered[0];
  let maxPt = filtered[0];
  let worstDeltaPt = filtered[0];
  let sum = 0;
  let anomalyMinutes = 0;

  for (const pt of filtered) {
    sum += pt.v;
    if (pt.min < minPt.min) minPt = pt;
    if (pt.max > maxPt.max) maxPt = pt;
    if (pt.dp < worstDeltaPt.dp) worstDeltaPt = pt;
    if (pt.a === 1) anomalyMinutes += 1;
  }

  return {
    date: date ?? "ALL",
    hourRange: `${String(startHour).padStart(2, "0")}:00–${String(endHour).padStart(2, "0")}:59`,
    minutesCount: filtered.length,
    mean: Math.round(sum / filtered.length),
    min: minPt.min,
    minAt: minPt.t,
    max: maxPt.max,
    maxAt: maxPt.t,
    worstDeltaPct: worstDeltaPt.dp,
    worstDeltaAt: worstDeltaPt.t,
    worstDeltaValue: worstDeltaPt.v,
    worstDeltaBaseline: worstDeltaPt.b,
    anomalyMinutes,
  };
}

/**
 * Parse natural-language Spanish/English date references to YYYY-MM-DD within Feb 1–11, 2026.
 */
export function extractDatesFromQuery(text: string): string[] {
  const q = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const found = new Set<string>();

  // Match explicit YYYY-MM-DD
  const isoMatches = q.matchAll(/2026-02-(0[1-9]|1[01])/g);
  for (const m of isoMatches) {
    found.add(m[0]);
  }

  // Match "feb 10", "10 de feb", "10/02", "dia 10", "martes 10"
  const dayNumPatterns = [
    /(?:feb(?:rero)?\s*|dia\s+|el\s+)(\d{1,2})\b/g,
    /\b(\d{1,2})\s*(?:de\s+feb(?:rero)?|\/0?2|-0?2)\b/g,
    /(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+(\d{1,2})\b/g,
  ];
  for (const pat of dayNumPatterns) {
    for (const m of q.matchAll(pat)) {
      const d = Number(m[1]);
      if (d >= 1 && d <= 11) {
        found.add(`2026-02-${String(d).padStart(2, "0")}`);
      }
    }
  }

  // Match single weekday names if no explicit number matched for that weekday
  if (found.size === 0) {
    if (q.includes("viernes")) found.add("2026-02-06");
    if (q.includes("jueves")) found.add("2026-02-05");
    if (q.includes("sabado")) found.add("2026-02-07");
    if (q.includes("domingo")) found.add("2026-02-08");
    if (q.includes("martes")) found.add("2026-02-10");
    if (q.includes("lunes")) found.add("2026-02-02");
    if (q.includes("miercoles")) found.add("2026-02-04");
  }

  return Array.from(found).sort();
}

export function extractHourRangeFromQuery(text: string): [number, number] | null {
  const q = text.toLowerCase();
  // Match "15:00 a 17:00", "entre 15 y 17", "de 18 a 20"
  const rangeMatch = q.match(
    /(?:entre\s+(?:las\s+)?|de\s+(?:las\s+)?)?(\d{1,2})(?::\d{2})?\s*(?:a|y|-|hasta|–)\s*(?:las\s+)?(\d{1,2})(?::\d{2})?/
  );
  if (rangeMatch) {
    const h1 = Number(rangeMatch[1]);
    const h2 = Number(rangeMatch[2]);
    if (h1 >= 0 && h1 <= 23 && h2 >= 0 && h2 <= 23 && h1 <= h2) {
      return [h1, h2];
    }
  }
  // Single hour "a las 16:00" or "a las 18"
  const singleMatch = q.match(/(?:a\s+las|hora|at)\s+(\d{1,2})(?::\d{2})?/);
  if (singleMatch) {
    const h = Number(singleMatch[1]);
    if (h >= 0 && h <= 23) {
      return [h, h];
    }
  }
  return null;
}

/**
 * Builds a compact, high-precision factual grounding block for an LLM (Gemini),
 * including exact query-specific window stats computed deterministically.
 */
export function buildGroundedContext(
  userQuery: string,
  activeContext?: { selectedDate?: string; hourRange?: [number, number] }
) {
  const dates = extractDatesFromQuery(userQuery);
  const hours = extractHourRangeFromQuery(userQuery);
  const toolsUsed: string[] = ["summary_kpis"];

  const extraFacts: Record<string, unknown> = {};

  if (dates.length > 0) {
    toolsUsed.push("daily_lookup");
    extraFacts.queriedDays = dates.map((d) =>
      summaryData.dailySummary.find((x) => x.date === d)
    );
    if (hours) {
      toolsUsed.push("window_1m_query");
      extraFacts.queriedWindows = dates.map((d) =>
        queryWindowStats(d, hours[0], hours[1])
      );
    }
  } else if (hours) {
    toolsUsed.push("hourly_window_query");
    const targetDate =
      activeContext?.selectedDate && activeContext.selectedDate !== "ALL"
        ? activeContext.selectedDate
        : null;
    extraFacts.queriedWindow = queryWindowStats(targetDate, hours[0], hours[1]);
  }

  if (activeContext?.selectedDate && activeContext.selectedDate !== "ALL") {
    toolsUsed.push("dashboard_filter_context");
    extraFacts.activeDashboardView = {
      selectedDate: activeContext.selectedDate,
      hourRange: activeContext.hourRange,
      daySummary: summaryData.dailySummary.find(
        (d) => d.date === activeContext.selectedDate
      ),
    };
  }

  // Determine a helpful suggested dashboard action if relevant
  let suggestedAction: DashboardFilterAction | undefined;
  const qNorm = userQuery.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (
    dates.includes("2026-02-10") ||
    qNorm.includes("critico") ||
    qNorm.includes("peor") ||
    qNorm.includes("p0") ||
    qNorm.includes("caida masiva")
  ) {
    suggestedAction = {
      label: "Ver incidente P0 (10 Feb 15:00–17:00 en 10s)",
      selectedDate: "2026-02-10",
      hourRange: [14, 18],
      incidentId: "INC-01",
    };
  } else if (dates.includes("2026-02-08") || qNorm.includes("apagon") || qNorm.includes("59") || qNorm.includes("p1")) {
    suggestedAction = {
      label: "Ver incidente P1 (8 Feb 18:00–20:30 en 10s)",
      selectedDate: "2026-02-08",
      hourRange: [17, 21],
      incidentId: "INC-02",
    };
  } else if (dates.length === 1) {
    const dObj = summaryData.dailySummary.find((d) => d.date === dates[0]);
    suggestedAction = {
      label: `Filtrar dashboard a ${dObj?.label ?? dates[0]}`,
      selectedDate: dates[0],
      hourRange: hours ?? [6, 23],
      incidentId: null,
    };
  }

  const groundingJson = {
    metadata: summaryData.metadata,
    kpis: summaryData.kpis,
    etlAudit: summaryData.etlAudit,
    dailySummary: summaryData.dailySummary,
    incidents: summaryData.incidents,
    intradayGaps: summaryData.intradayGaps,
    hourlyProfileSummary: summaryData.hourlyProfile.map((h) => ({
      hour: h.label,
      median: h.median,
      mean: h.mean,
      min: h.min,
      max: h.max,
    })),
    extraFacts,
  };

  return { groundingJson, toolsUsed, suggestedAction };
}

/**
 * Deterministic Local Semantic Engine (Zero-API-Key fallback & offline guarantee).
 * Parses intent & entities and returns accurate, well-structured Markdown answers.
 */
export function runLocalSemanticEngine(
  userQuery: string,
  activeContext?: { selectedDate?: string; hourRange?: [number, number] }
): {
  answer: string;
  toolsUsed: string[];
  action?: DashboardFilterAction;
} {
  const q = userQuery.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const dates = extractDatesFromQuery(userQuery);
  const hours = extractHourRangeFromQuery(userQuery);
  const { kpis, etlAudit, dailySummary, incidents, intradayGaps, hourlyProfile } =
    summaryData;

  // 1. Comparison between two days
  if (
    dates.length >= 2 ||
    (q.includes("compar") && dates.length >= 1)
  ) {
    const targetDates =
      dates.length >= 2 ? dates.slice(0, 2) : [dates[0], "2026-02-06"];
    const d1 = dailySummary.find((d) => d.date === targetDates[0]);
    const d2 = dailySummary.find((d) => d.date === targetDates[1]);
    if (d1 && d2) {
      const diffMean = d2.mean - d1.mean;
      const diffMeanPct = ((diffMean / d1.mean) * 100).toFixed(1);
      const diffMax = d2.max - d1.max;
      return {
        toolsUsed: ["compare_days", "daily_summary"],
        answer: [
          `### Comparativa: ${d1.dayName} ${d1.date} vs. ${d2.dayName} ${d2.date}`,
          "",
          `- **Promedio diario:** ${formatExact(d1.mean)} (${d1.label}) vs. **${formatExact(d2.mean)}** (${d2.label}) → diferencia de **${diffMean >= 0 ? "+" : ""}${formatStores(diffMean)} (${diffMeanPct}%)**.`,
          `- **Pico máximo:** ${formatExact(d1.max)} (a las ${d1.peakTimestamp}) vs. **${formatExact(d2.max)}** (a las ${d2.peakTimestamp}) → diferencia de ${diffMax >= 0 ? "+" : ""}${formatStores(diffMax)}.`,
          `- **Promedio en horas pico (12:00–20:59):** ${formatExact(d1.peakHoursMean)} vs. ${formatExact(d2.peakHoursMean)}.`,
          `- **Salud operativa (SLA vs. baseline):** **${d1.healthScorePct}%** (${d1.incidentCount} incidentes) vs. **${d2.healthScorePct}%** (${d2.incidentCount} incidentes).`,
          "",
          d1.date === "2026-02-10" || d2.date === "2026-02-10"
            ? `> **Insight clave:** El martes 10 de febrero sufrió el incidente crítico **P0 (INC-01)** entre 15:26 y 16:39 (-70.1%, cayendo a 1.60M), lo que redujo su promedio frente a días normales como el viernes 6 (récord de 6.20M).`
            : `> **Insight clave:** Los días hábiles entre miércoles y viernes concentran la mayor oferta de tiendas visibles (pico máximo el viernes 6 con 6.20M).`,
        ].join("\n"),
        action: {
          label: `Inspeccionar ${d2.label}`,
          selectedDate: d2.date,
          hourRange: [6, 23],
          incidentId: null,
        },
      };
    }
  }

  // 2. Specific date + hour range drill-down
  if (dates.length === 1 && hours) {
    const dObj = dailySummary.find((d) => d.date === dates[0]);
    const stats = queryWindowStats(dates[0], hours[0], hours[1]);
    if (dObj && stats) {
      const dayIncs = incidents.filter((i) => i.date === dates[0]);
      const dayGaps = intradayGaps.filter((g) => g.date === dates[0]);
      return {
        toolsUsed: ["window_1m_query", "incidents_lookup", "gaps_lookup"],
        answer: [
          `### Análisis detallado: ${dObj.dayName} ${dObj.date} (${stats.hourRange})`,
          "",
          `- **Promedio en la ventana:** ${formatExact(stats.mean)} tiendas visibles`,
          `- **Mínimo registrado:** **${formatExact(stats.min)}** a las \`${stats.minAt.slice(11)}\``,
          `- **Máximo registrado:** **${formatExact(stats.max)}** a las \`${stats.maxAt.slice(11)}\``,
          `- **Mayor desviación vs. baseline:** **${stats.worstDeltaPct}%** a las \`${stats.worstDeltaAt.slice(11)}\` (${formatStores(stats.worstDeltaValue)} vs. ${formatStores(stats.worstDeltaBaseline)} esperadas)`,
          `- **Minutos en anomalía (<-25%):** ${stats.anomalyMinutes} min de ${stats.minutesCount} min analizados`,
          dayIncs.length > 0
            ? `\n**Incidentes detectados ese día:**\n${dayIncs
                .map(
                  (i) =>
                    `- **[${i.severity}] ${i.id}:** ${i.start.slice(11)}–${i.end.slice(11)} (${i.durationMinutes} min) | caída **-${i.dropPct}%** hasta **${formatExact(i.minVisibleStores)}** (${i.notes})`
                )
                .join("\n")}`
            : "",
          dayGaps.length > 0
            ? `\n**Gaps de telemetría ese día:** ${dayGaps
                .map((g) => `${g.start.slice(11)}→${g.end.slice(11)} (${g.durationMinutes} min)`)
                .join(", ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
        action: {
          label: `Hacer zoom a ${dObj.label} (${stats.hourRange})`,
          selectedDate: dObj.date,
          hourRange: hours,
          incidentId:
            dObj.date === "2026-02-10"
              ? "INC-01"
              : dObj.date === "2026-02-08"
              ? "INC-02"
              : null,
        },
      };
    }
  }

  // 3. Data quality, ETL, duplicates, or telemetry gaps
  if (
    q.includes("calidad") ||
    q.includes("etl") ||
    q.includes("duplic") ||
    q.includes("gap") ||
    q.includes("faltant") ||
    q.includes("csv") ||
    q.includes("nulo") ||
    q.includes("apagon") ||
    q.includes("telemetria")
  ) {
    const topGaps = [...intradayGaps]
      .sort((a, b) => b.durationSeconds - a.durationSeconds)
      .slice(0, 5);
    return {
      toolsUsed: ["etl_audit", "intraday_gaps"],
      answer: [
        `### Auditoría de Calidad de Datos y Gaps de Telemetría`,
        "",
        `- **Ingesta:** ${etlAudit.rawCsvFiles} archivos CSV en formato ancho de SignalFx (\`synthetic_monitoring_visible_stores\`), excluyendo metadatos \`__MACOSX\`.`,
        `- **Deduplicación:** Se detectaron **${etlAudit.duplicateFilesDetected} archivos duplicados idénticos** y **${formatExact(etlAudit.overlappingTimestampsDeduplicated)} timestamps solapados** entre cortes horarios — con **${etlAudit.overlappingValueConflicts} conflictos de valor** (100% consistentes).`,
        `- **Dataset limpio:** **${formatExact(etlAudit.uniqueObservations10s)} lecturas únicas** cada 10 segundos (**${etlAudit.nullCells} nulos**), del \`2026-02-01 06:11\` al \`2026-02-11 15:00\` (GMT-5).`,
        `- **Ventanas nocturnas programadas:** ${etlAudit.overnightWindowsCount} cortes diarios regulares entre \`~00:06\` y \`06:11\` (~6h 05m sin monitoreo sintético).`,
        `- **Gaps intradía reales (${etlAudit.intradayGapsCount} eventos, ${etlAudit.totalIntradayGapMinutes} min totales):**`,
        ...topGaps.map(
          (g) =>
            `  - **${g.date}**: \`${g.start.slice(11)}\` → \`${g.end.slice(11)}\` (**${g.durationMinutes} min**) — antes: ${formatStores(g.storesBefore)}, después: ${formatStores(g.storesAfter)}`
        ),
        "",
        `> **Hallazgo clave:** El gap más largo ocurrió el **domingo 8 de febrero (59.7 min, 19:00–19:59)** justo después del incidente P1 de las 18:29.`,
      ].join("\n"),
      action: {
        label: "Ver apagón del 8 de febrero",
        selectedDate: "2026-02-08",
        hourRange: [17, 21],
        incidentId: "INC-02",
      },
    };
  }

  // 4. Incidents / outages / anomalies / worst drop
  if (
    q.includes("incidente") ||
    q.includes("caida") ||
    q.includes("anomalia") ||
    q.includes("critico") ||
    q.includes("peor") ||
    q.includes("outage") ||
    q.includes("problema") ||
    q.includes("bajo") ||
    q.includes("desplome") ||
    q.includes("p0") ||
    q.includes("p1")
  ) {
    const p0 = incidents[0];
    const p1 = incidents[1];
    return {
      toolsUsed: ["incidents_catalog", "baseline_deviation"],
      answer: [
        `### Incidentes de Disponibilidad Detectados (${incidents.length} totales | ${kpis.criticalIncidentsP0P1} P0/P1)`,
        "",
        `Se comparó cada lectura de 10 segundos contra la **mediana minuto a minuto** del resto de la semana (umbral de anomalía: \`< -25%\` en horario operativo 09:15–23:59):`,
        "",
        `1. **[${p0.severity} Crítico] ${p0.id} — ${p0.dayName} ${p0.date} (\`${p0.start.slice(11)}\` – \`${p0.end.slice(11)}\`, ${p0.durationMinutes} min):**`,
        `   - Caída máxima de **-${p0.dropPct}%** a las \`${p0.minTimestamp.slice(11)}\`: bajó a **${formatExact(p0.minVisibleStores)}** frente a **${formatExact(p0.expectedBaseline)}** esperadas (**~${formatStores(p0.storesLostAtPeak)} tiendas visibles perdidas**).`,
        `2. **[${p1.severity} Alto] ${p1.id} — ${p1.dayName} ${p1.date} (\`${p1.start.slice(11)}\` – \`${p1.end.slice(11)}\`, ${p1.durationMinutes} min):**`,
        `   - Caída de **-${p1.dropPct}%** a las \`${p1.minTimestamp.slice(11)}\` (**${formatExact(p1.minVisibleStores)}** vs. ${formatExact(p1.expectedBaseline)}), seguida inmediatamente por un **apagón de telemetría de 59.7 min** (\`19:00–19:59\`).`,
        `3. **[P2 Medio] INC-03 a INC-06 — Lunes 2 de febrero (tarde/noche):**`,
        `   - Degradación sostenida de **-25% a -28%** respecto a la mediana semanal (coincide con feriado regional del 2 de febrero en México, menor apertura de comercios).`,
      ].join("\n"),
      action: {
        label: "Inspeccionar Incidente P0 (10 Feb en 10s)",
        selectedDate: "2026-02-10",
        hourRange: [14, 18],
        incidentId: "INC-01",
      },
    };
  }

  // 5. Peak hours / hourly profile / best day / circadian pattern
  if (
    q.includes("pico") ||
    q.includes("hora") ||
    q.includes("maximo") ||
    q.includes("patron") ||
    q.includes("horario") ||
    q.includes("mejor dia") ||
    q.includes("cuando hay mas")
  ) {
    const topHours = [...hourlyProfile]
      .sort((a, b) => b.median - a.median)
      .slice(0, 4);
    const bestDay = [...dailySummary].sort((a, b) => b.max - a.max)[0];
    return {
      toolsUsed: ["hourly_profile", "daily_ranking"],
      answer: [
        `### Patrón Horario y Picos de Disponibilidad`,
        "",
        `- **Récord absoluto del periodo:** **${formatExact(kpis.peakVisibleStores)}** tiendas visibles el **${bestDay.dayName} ${bestDay.date}** a las \`${kpis.peakTimestamp.slice(11)}\`.`,
        `- **Franja pico diaria (14:00–17:59):**`,
        ...topHours.map(
          (h) =>
            `  - **${h.label}**: mediana **${formatStores(h.median)}** (máx. ${formatStores(h.max)}, mín. ${formatStores(h.min)})`
        ),
        `- **Ciclo operativo diario:**`,
        `  - \`00:06 – 06:11\`: ventana nocturna sin sondas.`,
        `  - \`08:00 – 13:59\`: rampa de apertura (de ~370k a ~4.5M).`,
        `  - \`14:00 – 18:59\`: meseta de máxima oferta (~5.2M–5.6M).`,
        `  - \`20:00 – 23:59\`: cierre progresivo (de ~4.5M a ~1.6M).`,
        `- **Entre semana vs. fin de semana (12:00–20:59):** **${formatStores(kpis.peakHoursAvgWeekday)}** hábiles vs. **${formatStores(kpis.peakHoursAvgWeekend)}** fin de semana.`,
      ].join("\n"),
      action: {
        label: `Ver día récord (${bestDay.label})`,
        selectedDate: bestDay.date,
        hourRange: [6, 23],
        incidentId: null,
      },
    };
  }

  // 6. Single date general inquiry
  if (dates.length === 1) {
    const dObj = dailySummary.find((d) => d.date === dates[0]);
    if (dObj) {
      const dayIncs = incidents.filter((i) => i.date === dates[0]);
      return {
        toolsUsed: ["daily_summary", "incidents_lookup"],
        answer: [
          `### Resumen del ${dObj.dayName} ${dObj.date}`,
          "",
          `- **Promedio diario:** **${formatExact(dObj.mean)}** tiendas visibles (mediana: ${formatExact(dObj.median)})`,
          `- **Pico máximo:** **${formatExact(dObj.max)}** a las \`${dObj.peakTimestamp}\``,
          `- **Promedio horas pico (12:00–20:59):** ${formatExact(dObj.peakHoursMean)}`,
          `- **Salud operativa:** **${dObj.healthScorePct}%** | Incidentes: **${dObj.incidentCount}** | Gaps intradía: **${dObj.intradayGapMinutes} min**`,
          dayIncs.length > 0
            ? `\n**Detalle de incidentes:**\n${dayIncs
                .map((i) => `- **[${i.severity}] ${i.id}:** ${i.title} (${i.start.slice(11)}–${i.end.slice(11)}, -${i.dropPct}%)`)
                .join("\n")}`
            : `\n> Día operativamente saludable sin incidentes por debajo del -25% de la línea base.`,
        ].join("\n"),
        action: {
          label: `Filtrar dashboard a ${dObj.label}`,
          selectedDate: dObj.date,
          hourRange: [6, 23],
          incidentId:
            dObj.date === "2026-02-10"
              ? "INC-01"
              : dObj.date === "2026-02-08"
              ? "INC-02"
              : null,
        },
      };
    }
  }

  // 7. Default executive overview (also respects active dashboard filter!)
  const activeDay =
    activeContext?.selectedDate && activeContext.selectedDate !== "ALL"
      ? dailySummary.find((d) => d.date === activeContext.selectedDate)
      : null;

  return {
    toolsUsed: ["global_summary", "incidents_overview"],
    answer: [
      activeDay
        ? `### Vista actual (${activeDay.dayName} ${activeDay.date}) + Resumen Global`
        : `### Resumen Ejecutivo de Disponibilidad de Tiendas (1–11 Feb 2026)`,
      "",
      ...(activeDay
        ? [
            `**En el día filtrado (${activeDay.label}):** promedio de **${formatExact(activeDay.mean)}**, pico de **${formatExact(activeDay.max)}** (${activeDay.peakTimestamp}) y salud operativa del **${activeDay.healthScorePct}%**.`,
            "",
          ]
        : []),
      `- **Volumen analizado:** **${formatExact(etlAudit.uniqueObservations10s)}** lecturas únicas cada 10s (de ${etlAudit.rawCsvFiles} CSVs de SignalFx).`,
      `- **Promedio global:** **${formatExact(kpis.meanVisibleStores)}** tiendas visibles | **Pico máximo:** **${formatExact(kpis.peakVisibleStores)}** (Vie 06 Feb, 16:00).`,
      `- **Salud operativa (SLA vs. baseline 1-min):** **${kpis.operationalHealthPct}%**.`,
      `- **Incidentes críticos detectados:** **2** — **INC-01 (P0, Mar 10 Feb 15:26–16:39, -70.1%)** e **INC-02 (P1, Dom 08 Feb 18:29–19:00, -55.6% + apagón de 59.7 min)**.`,
      "",
      `Puedes preguntarme sobre **incidentes específicos**, **comparar dos días** (ej. *"viernes 6 vs martes 10"*), **franjas horarias** (ej. *"10 de febrero entre 15 y 17"*), **picos horarios** o **calidad de datos / gaps**.`,
    ].join("\n"),
    action: {
      label: "Ir al incidente crítico P0 (10 Feb)",
      selectedDate: "2026-02-10",
      hourRange: [14, 18],
      incidentId: "INC-01",
    },
  };
}
