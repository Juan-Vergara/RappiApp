"use client";

import type { DailySummary, HeatmapCell } from "@/lib/types";
import { formatExact, formatStores } from "@/lib/analytics-engine";

interface HourlyHeatmapProps {
  cells: HeatmapCell[];
  days: DailySummary[];
  selectedDate: string;
  onCellClick: (date: string, hour: number) => void;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06..23

function getCellColor(cell: HeatmapCell | undefined): string {
  if (!cell || cell.status === "missing") {
    return "bg-slate-900/90 border-slate-800/80 text-slate-600";
  }
  switch (cell.status) {
    case "critical":
      return "bg-rose-600/85 border-rose-400/70 text-white shadow-[0_0_12px_rgba(244,63,94,0.35)]";
    case "degraded":
      return "bg-amber-500/75 border-amber-400/60 text-slate-950 font-semibold";
    case "peak":
      return "bg-sky-500/70 border-sky-400/50 text-white";
    default:
      return "bg-emerald-500/35 border-emerald-500/30 text-emerald-100 hover:bg-emerald-500/50";
  }
}

export function HourlyHeatmap({
  cells,
  days,
  selectedDate,
  onCellClick,
}: HourlyHeatmapProps) {
  const cellMap = new Map<string, HeatmapCell>();
  for (const c of cells) {
    cellMap.set(`${c.date}-${c.hour}`, c);
  }

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Mapa de Calor Operativo (Día × Hora)
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Desviación porcentual frente a la mediana horaria. Haz clic en cualquier celda para hacer zoom en esa ventana.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-rose-600 border border-rose-400" />
            Crítico (&lt;-50%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-amber-500 border border-amber-400" />
            Degradado (&lt;-20%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-500/45 border border-emerald-500/40" />
            Normal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-sky-500/75 border border-sky-400" />
            Pico (&gt;+10%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-slate-900 border border-slate-700" />
            Sin datos
          </span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[680px]">
          {/* Header Hours */}
          <div className="grid grid-cols-[96px_repeat(18,minmax(0,1fr))] gap-1 pb-1.5">
            <div className="text-[11px] font-medium text-slate-500">Día / Hora</div>
            {HOURS.map((hr) => (
              <div
                key={hr}
                className="text-center font-mono text-[10px] font-medium text-slate-400"
              >
                {String(hr).padStart(2, "0")}h
              </div>
            ))}
          </div>

          {/* Rows per day */}
          <div className="space-y-1">
            {days.map((day) => {
              const isSelectedRow = selectedDate === day.date;
              return (
                <div
                  key={day.date}
                  className={`grid grid-cols-[96px_repeat(18,minmax(0,1fr))] items-center gap-1 rounded-lg px-0.5 py-0.5 transition ${
                    isSelectedRow ? "bg-white/5 ring-1 ring-[#ff441f]/50" : ""
                  }`}
                >
                  <div className="truncate pr-1 text-xs font-medium text-slate-300">
                    {day.label}
                  </div>
                  {HOURS.map((hr) => {
                    const cell = cellMap.get(`${day.date}-${hr}`);
                    const tooltipText =
                      cell && cell.avg !== null
                        ? `${day.dayName} ${day.date} ${String(hr).padStart(2, "0")}:00\nPromedio: ${formatExact(cell.avg)}\nMínimo: ${formatExact(cell.min ?? 0)}\nMediana horaria: ${formatExact(cell.baseline)}\nDesviación prom: ${cell.deltaPct}% (mín: ${cell.minDeltaPct}%)`
                        : `${day.dayName} ${day.date} ${String(hr).padStart(2, "0")}:00 — Sin lecturas`;

                    return (
                      <button
                        key={hr}
                        type="button"
                        onClick={() => onCellClick(day.date, hr)}
                        title={tooltipText}
                        className={`flex h-7 items-center justify-center rounded border text-[10px] font-mono transition hover:scale-105 hover:z-10 cursor-pointer ${getCellColor(
                          cell
                        )}`}
                      >
                        {cell && cell.avg !== null
                          ? cell.status === "critical"
                            ? `${Math.round(cell.minDeltaPct ?? cell.deltaPct ?? 0)}%`
                            : formatStores(cell.avg).replace(".00", "")
                          : "—"}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
