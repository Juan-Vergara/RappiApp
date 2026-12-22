"use client";

import { useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  Database,
  MessageSquare,
  Search,
  WifiOff,
} from "lucide-react";
import type { EtlAudit, Incident, TelemetryGap } from "@/lib/types";
import { formatExact, formatStores } from "@/lib/analytics-engine";

interface IncidentsTableProps {
  incidents: Incident[];
  gaps: TelemetryGap[];
  etlAudit: EtlAudit;
  onInspectIncident: (inc: Incident) => void;
  onInspectGap: (gap: TelemetryGap) => void;
  onAskAi: (prompt: string) => void;
}

const SEV_STYLES: Record<Incident["severity"], string> = {
  P0: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  P1: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  P2: "bg-amber-500/20 text-amber-300 border-amber-500/40",
};

export function IncidentsTable({
  incidents,
  gaps,
  etlAudit,
  onInspectIncident,
  onInspectGap,
  onAskAi,
}: IncidentsTableProps) {
  const [tab, setTab] = useState<"incidents" | "gaps" | "etl">("incidents");
  const [sevFilter, setSevFilter] = useState<"ALL" | "P0" | "P1" | "P2">("ALL");

  const filteredIncidents =
    sevFilter === "ALL"
      ? incidents
      : incidents.filter((i) => i.severity === sevFilter);

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b0f19] p-1">
          <button
            onClick={() => setTab("incidents")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === "incidents"
                ? "bg-[#ff441f] text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <AlertOctagon className="h-3.5 w-3.5" />
            Incidentes ({incidents.length})
          </button>
          <button
            onClick={() => setTab("gaps")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === "gaps"
                ? "bg-[#ff441f] text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <WifiOff className="h-3.5 w-3.5" />
            Gaps Intradía ({gaps.length})
          </button>
          <button
            onClick={() => setTab("etl")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === "etl"
                ? "bg-[#ff441f] text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Auditoría ETL
          </button>
        </div>

        {tab === "incidents" && (
          <div className="flex items-center gap-1 text-xs">
            {(["ALL", "P0", "P1", "P2"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSevFilter(s)}
                className={`rounded-md border px-2 py-1 font-medium transition cursor-pointer ${
                  sevFilter === s
                    ? "border-slate-500 bg-slate-800 text-white"
                    : "border-slate-800 bg-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {s === "ALL" ? "Todas" : s}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === "incidents" && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">ID / Sev</th>
                <th className="pb-2.5 pr-3">Fecha y Ventana</th>
                <th className="pb-2.5 pr-3">Duración</th>
                <th className="pb-2.5 pr-3">Caída Máx.</th>
                <th className="pb-2.5 pr-3">Mínimo vs. Baseline</th>
                <th className="pb-2.5 pr-3">Detalle</th>
                <th className="pb-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredIncidents.map((inc) => (
                <tr
                  key={inc.id}
                  className="transition hover:bg-slate-800/35"
                >
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${SEV_STYLES[inc.severity]}`}
                      >
                        {inc.severity}
                      </span>
                      <span className="font-mono font-medium text-slate-200">
                        {inc.id}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <div className="font-medium text-slate-200">
                      {inc.dayName} {inc.date}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {inc.start.slice(11)} → {inc.end.slice(11)}
                    </div>
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-300 whitespace-nowrap">
                    {inc.durationMinutes} min
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span className="font-mono font-bold text-rose-400">
                      -{inc.dropPct}%
                    </span>
                    <div className="text-[11px] text-slate-500">
                      -{formatStores(inc.storesLostAtPeak)} tiendas
                    </div>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <div className="font-mono font-semibold text-white">
                      {formatExact(inc.minVisibleStores)}
                    </div>
                    <div className="font-mono text-[11px] text-sky-400/90">
                      base: {formatExact(inc.expectedBaseline)}
                    </div>
                  </td>
                  <td className="py-3 pr-3 max-w-[260px]">
                    <p className="font-medium text-slate-200 line-clamp-1">
                      {inc.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                      {inc.notes}
                    </p>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => onInspectIncident(inc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#ff441f]/60 hover:text-white cursor-pointer"
                      >
                        <Search className="h-3 w-3" />
                        {inc.severity === "P0" || inc.severity === "P1"
                          ? "Zoom 10s"
                          : "Ver"}
                      </button>
                      <button
                        onClick={() =>
                          onAskAi(
                            `Explícame en detalle qué ocurrió en el incidente ${inc.id} del ${inc.date} entre ${inc.start.slice(11, 16)} y ${inc.end.slice(11, 16)} y cuál fue su impacto.`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#ff441f]/40 bg-[#ff441f]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#ff6b4a] hover:bg-[#ff441f]/20 cursor-pointer"
                      >
                        <MessageSquare className="h-3 w-3" />
                        IA
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "gaps" && (
        <div className="mt-4 overflow-x-auto">
          <p className="mb-3 text-xs text-slate-400">
            Se separaron automáticamente las <strong>{etlAudit.overnightWindowsCount} ventanas nocturnas programadas</strong> (~00:06–06:11) de los{" "}
            <strong className="text-amber-300">{gaps.length} cortes intradía inesperados</strong> de telemetría:
          </p>
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">Fecha</th>
                <th className="pb-2.5 pr-3">Inicio → Fin</th>
                <th className="pb-2.5 pr-3">Duración</th>
                <th className="pb-2.5 pr-3">Tiendas Antes / Después</th>
                <th className="pb-2.5 text-right">Inspeccionar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {[...gaps]
                .sort((a, b) => b.durationSeconds - a.durationSeconds)
                .map((gap) => (
                  <tr key={gap.start} className="hover:bg-slate-800/35">
                    <td className="py-2.5 pr-3 font-medium text-slate-200">
                      {gap.date}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {gap.start.slice(11)} → {gap.end.slice(11)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`font-mono font-bold ${
                          gap.durationMinutes >= 30
                            ? "text-rose-400"
                            : "text-amber-300"
                        }`}
                      >
                        {gap.durationMinutes} min
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {formatExact(gap.storesBefore)} →{" "}
                      {formatExact(gap.storesAfter)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => onInspectGap(gap)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#ff441f]/60 cursor-pointer"
                      >
                        <Search className="h-3 w-3" /> Ver día
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "etl" && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "CSVs de SignalFx ingeridos",
              val: `${etlAudit.rawCsvFiles} archivos`,
              desc: "Formato ancho horizontal (363 columnas/hora). Carpeta __MACOSX excluida.",
            },
            {
              title: "Deduplicación sin conflictos",
              val: `${formatExact(etlAudit.overlappingTimestampsDeduplicated)} solapes`,
              desc: `${etlAudit.duplicateFilesDetected} archivos duplicados idénticos · ${etlAudit.overlappingValueConflicts} conflictos de valor.`,
            },
            {
              title: "Serie temporal limpia (10s)",
              val: `${formatExact(etlAudit.uniqueObservations10s)} puntos`,
              desc: `${etlAudit.nullCells} celdas nulas · Agregados en ${formatExact(etlAudit.aggregatedPoints1m)} buckets de 1 min.`,
            },
            {
              title: "Baseline 1-min sin falsos positivos",
              val: "Mediana minuto a minuto",
              desc: "Refinado desde buckets de 10m para eliminar 11 falsos positivos en rampa matutina.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-800 bg-[#0b0f19]/80 p-4"
            >
              <div className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span className="text-[11px] font-semibold uppercase tracking-wider">
                  Verificado
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-400">{item.title}</p>
              <p className="mt-0.5 text-lg font-bold text-white">{item.val}</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
