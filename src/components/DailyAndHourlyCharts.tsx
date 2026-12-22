"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Area,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailySummary, HourlyProfile } from "@/lib/types";
import { formatExact, formatStores } from "@/lib/analytics-engine";

interface DailyAndHourlyChartsProps {
  dailySummary: DailySummary[];
  hourlyProfile: HourlyProfile[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

export function DailyAndHourlyCharts({
  dailySummary,
  hourlyProfile,
  selectedDate,
  onSelectDate,
}: DailyAndHourlyChartsProps) {
  const orderedHours = hourlyProfile.filter((h) => h.hour >= 6);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {/* Daily Comparison Chart */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Comparativa Diaria (Promedio vs. Pico Máximo)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Haz clic en cualquier barra para filtrar el dashboard a ese día.
            </p>
          </div>
          {selectedDate !== "ALL" && (
            <button
              onClick={() => onSelectDate("ALL")}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Ver todos
            </button>
          )}
        </div>

        <div className="mt-4 h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={dailySummary}
              margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              onClick={(state) => {
                const payload = state?.activePayload?.[0]?.payload as
                  | DailySummary
                  | undefined;
                if (payload?.date) {
                  onSelectDate(
                    selectedDate === payload.date ? "ALL" : payload.date
                  );
                }
              }}
            >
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
              />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => formatStores(v)}
                width={52}
              />
              <Tooltip
                cursor={{ fill: "rgba(148,163,184,0.08)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as DailySummary;
                  return (
                    <div className="rounded-xl border border-slate-700 bg-[#0f172a]/95 p-3 text-xs shadow-2xl">
                      <p className="font-semibold text-white">
                        {d.dayName} {d.date}
                        {d.isPartialDay ? " (parcial)" : ""}
                      </p>
                      <div className="mt-2 space-y-1">
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Pico máximo:</span>
                          <span className="font-mono font-bold text-[#ff6b4a]">
                            {formatExact(d.max)} ({d.peakTimestamp.slice(0, 5)})
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Promedio día:</span>
                          <span className="font-mono text-sky-300">
                            {formatExact(d.mean)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Salud SLA:</span>
                          <span
                            className={`font-mono font-semibold ${
                              d.healthScorePct < 95
                                ? "text-amber-400"
                                : "text-emerald-400"
                            }`}
                          >
                            {d.healthScorePct}% ({d.incidentCount} inc.)
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="max" name="Pico máximo" radius={[6, 6, 0, 0]} className="cursor-pointer">
                {dailySummary.map((entry) => {
                  const isSel = selectedDate === entry.date;
                  const hasCrit =
                    entry.maxSeverity === "P0" || entry.maxSeverity === "P1";
                  const fill = isSel
                    ? "#ff441f"
                    : hasCrit
                    ? "#f43f5e"
                    : "#fb923c";
                  return (
                    <Cell
                      key={entry.date}
                      fill={fill}
                      fillOpacity={
                        selectedDate === "ALL" || isSel ? 0.9 : 0.35
                      }
                    />
                  );
                })}
              </Bar>
              <Bar dataKey="mean" name="Promedio diario" radius={[6, 6, 0, 0]} className="cursor-pointer">
                {dailySummary.map((entry) => {
                  const isSel = selectedDate === entry.date;
                  return (
                    <Cell
                      key={entry.date}
                      fill="#38bdf8"
                      fillOpacity={
                        selectedDate === "ALL" || isSel ? 0.85 : 0.3
                      }
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-orange-400" />
            Pico diario (normal)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-rose-500" />
            Día con incidente P0/P1
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-sky-400" />
            Promedio diario
          </span>
        </div>
      </div>

      {/* Hourly Circadian Profile */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-5">
        <div>
          <h2 className="text-base font-semibold text-white">
            Perfil Horario (Ciclo Circadiano 06:00 – 23:00)
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Mediana vs. Máximo y Mínimo histórico por hora. Nota las caídas anómalas del mínimo en 15h–16h y 18h.
          </p>
        </div>

        <div className="mt-4 h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={orderedHours}
              margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
            >
              <defs>
                <linearGradient id="hourlyBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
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
              />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => formatStores(v)}
                width={52}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const h = payload[0].payload as HourlyProfile;
                  return (
                    <div className="rounded-xl border border-slate-700 bg-[#0f172a]/95 p-3 text-xs shadow-2xl">
                      <p className="font-semibold text-white">
                        Franja {h.label} – {String(h.hour).padStart(2, "0")}:59
                      </p>
                      <div className="mt-2 space-y-1">
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Máximo:</span>
                          <span className="font-mono text-emerald-400">
                            {formatExact(h.max)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Mediana (P50):</span>
                          <span className="font-mono font-bold text-sky-300">
                            {formatExact(h.median)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-400">Mínimo:</span>
                          <span className="font-mono text-rose-400">
                            {formatExact(h.min)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="max"
                stroke="#10b981"
                strokeWidth={1.25}
                fill="url(#hourlyBand)"
                name="Máximo"
              />
              <Line
                type="monotone"
                dataKey="median"
                stroke="#38bdf8"
                strokeWidth={2.5}
                dot={{ r: 2.5, fill: "#38bdf8" }}
                name="Mediana (P50)"
              />
              <Line
                type="monotone"
                dataKey="min"
                stroke="#f43f5e"
                strokeWidth={1.75}
                strokeDasharray="4 3"
                dot={{ r: 2.5, fill: "#f43f5e" }}
                name="Mínimo"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            Máximo horario
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            Mediana (P50)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-500" />
            Mínimo (revela caídas 15–16h y 18h)
          </span>
        </div>
      </div>
    </div>
  );
}
