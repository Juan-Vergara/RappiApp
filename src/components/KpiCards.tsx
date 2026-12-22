"use client";

import {
  Activity,
  AlertTriangle,
  Database,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import type { DailySummary, EtlAudit, GlobalKpis } from "@/lib/types";
import { formatExact, formatStores } from "@/lib/analytics-engine";

interface KpiCardsProps {
  kpis: GlobalKpis;
  etlAudit: EtlAudit;
  activeDay: DailySummary | null;
}

export function KpiCards({ kpis, etlAudit, activeDay }: KpiCardsProps) {
  const cards = activeDay
    ? [
        {
          label: `Pico del día (${activeDay.label})`,
          value: formatStores(activeDay.max),
          sub: `${formatExact(activeDay.max)} a las ${activeDay.peakTimestamp}`,
          icon: TrendingUp,
          accent: "text-[#ff441f] bg-[#ff441f]/10 border-[#ff441f]/25",
        },
        {
          label: "Promedio del día",
          value: formatStores(activeDay.mean),
          sub: `Horas pico (12–20h): ${formatStores(activeDay.peakHoursMean)}`,
          icon: Activity,
          accent: "text-sky-400 bg-sky-500/10 border-sky-500/25",
        },
        {
          label: "Salud operativa (SLA)",
          value: `${activeDay.healthScorePct.toFixed(2)}%`,
          sub: "Lecturas ≥ 75% del baseline 1-min",
          icon: ShieldCheck,
          accent:
            activeDay.healthScorePct >= 95
              ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25"
              : "text-amber-400 bg-amber-500/10 border-amber-500/25",
        },
        {
          label: "Incidentes ese día",
          value: `${activeDay.incidentCount}`,
          sub: activeDay.maxSeverity
            ? `Severidad máxima: ${activeDay.maxSeverity}`
            : "Sin caídas anómalas (>25%)",
          icon: AlertTriangle,
          accent:
            activeDay.incidentCount > 0
              ? "text-rose-400 bg-rose-500/10 border-rose-500/25"
              : "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
        },
        {
          label: "Lecturas / Gaps intradía",
          value: formatExact(activeDay.pointsCount),
          sub:
            activeDay.intradayGapMinutes > 0
              ? `${activeDay.intradayGapCount} gap(s) · ${activeDay.intradayGapMinutes} min sin señal`
              : "0 gaps intradía de telemetría",
          icon: Database,
          accent: "text-violet-400 bg-violet-500/10 border-violet-500/25",
        },
      ]
    : [
        {
          label: "Pico histórico visible",
          value: formatStores(kpis.peakVisibleStores),
          sub: `${formatExact(kpis.peakVisibleStores)} · Vie 06 Feb 16:00`,
          icon: TrendingUp,
          accent: "text-[#ff441f] bg-[#ff441f]/10 border-[#ff441f]/25",
        },
        {
          label: "Promedio global (11 días)",
          value: formatStores(kpis.meanVisibleStores),
          sub: `Pico hábil: ${formatStores(kpis.peakHoursAvgWeekday)} · Fin sem: ${formatStores(kpis.peakHoursAvgWeekend)}`,
          icon: Activity,
          accent: "text-sky-400 bg-sky-500/10 border-sky-500/25",
        },
        {
          label: "Salud operativa (SLA)",
          value: `${kpis.operationalHealthPct.toFixed(2)}%`,
          sub: "Cumplimiento horario operativo vs. baseline",
          icon: ShieldCheck,
          accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/25",
        },
        {
          label: "Incidentes críticos (P0/P1)",
          value: `${kpis.criticalIncidentsP0P1} / ${kpis.totalIncidents}`,
          sub: "Peor caída: -70.1% (Mar 10 Feb · 72.3 min)",
          icon: AlertTriangle,
          accent: "text-rose-400 bg-rose-500/10 border-rose-500/25",
        },
        {
          label: "Telemetría deduplicada",
          value: formatExact(etlAudit.uniqueObservations10s),
          sub: `${etlAudit.rawCsvFiles} CSVs · ${etlAudit.intradayGapsCount} gaps (${etlAudit.totalIntradayGapMinutes}m)`,
          icon: Database,
          accent: "text-violet-400 bg-violet-500/10 border-violet-500/25",
        },
      ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="group relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-4 transition-all hover:border-slate-700 hover:bg-[#131d31]"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </p>
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${card.accent}`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold tracking-tight text-white">
              {card.value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-400" title={card.sub}>
              {card.sub}
            </p>
          </div>
        );
      })}
    </div>
  );
}
