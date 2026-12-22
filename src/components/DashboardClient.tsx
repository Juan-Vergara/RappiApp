"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Calendar,
  Clock,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Zap,
} from "lucide-react";
import type {
  DashboardFilterAction,
  Incident,
  IncidentPoint10s,
  SummaryData,
  TelemetryGap,
  TimeseriesPoint1m,
} from "@/lib/types";
import { KpiCards } from "./KpiCards";
import { AvailabilityChart } from "./AvailabilityChart";
import { HourlyHeatmap } from "./HourlyHeatmap";
import { DailyAndHourlyCharts } from "./DailyAndHourlyCharts";
import { IncidentsTable } from "./IncidentsTable";
import { SemanticChatPanel } from "./SemanticChatPanel";

interface DashboardClientProps {
  summary: SummaryData;
  timeseries1m: TimeseriesPoint1m[];
  incidents10s: Record<string, IncidentPoint10s[]>;
}

const HOUR_PRESETS: Array<{ label: string; range: [number, number] }> = [
  { label: "Todo el día (06–23h)", range: [6, 23] },
  { label: "Rampa mañana (06–11h)", range: [6, 11] },
  { label: "Horas pico (12–18h)", range: [12, 18] },
  { label: "Tarde / Noche (18–23h)", range: [18, 23] },
];

export function DashboardClient({
  summary,
  timeseries1m,
  incidents10s,
}: DashboardClientProps) {
  const [selectedDate, setSelectedDate] = useState<string>("ALL");
  const [hourRange, setHourRange] = useState<[number, number]>([6, 23]);
  const [granularity, setGranularity] = useState<"1m" | "10m" | "1h">("10m");
  const [showBaseline, setShowBaseline] = useState<boolean>(true);
  const [activeIncidentId, setActiveIncidentId] = useState<string | null>(null);
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState<boolean>(true);

  const activeDay = useMemo(
    () =>
      selectedDate === "ALL"
        ? null
        : summary.dailySummary.find((d) => d.date === selectedDate) ?? null,
    [selectedDate, summary.dailySummary]
  );

  const activeIncident = useMemo(
    () =>
      activeIncidentId
        ? summary.incidents.find((i) => i.id === activeIncidentId) ?? null
        : null,
    [activeIncidentId, summary.incidents]
  );

  const activeIncidentPoints = activeIncidentId
    ? incidents10s[activeIncidentId] ?? null
    : null;

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    setActiveIncidentId(null);
    if (date !== "ALL" && granularity === "10m") {
      setGranularity("1m");
    }
  };

  const handleInspectIncident = (inc: Incident) => {
    setSelectedDate(inc.date);
    const startH = Math.max(6, Number(inc.start.slice(11, 13)) - 1);
    const endH = Math.min(23, Number(inc.end.slice(11, 13)) + 1);
    setHourRange([startH, endH]);
    if (incidents10s[inc.id]) {
      setActiveIncidentId(inc.id);
    } else {
      setActiveIncidentId(null);
      setGranularity("1m");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleInspectGap = (gap: TelemetryGap) => {
    setSelectedDate(gap.date);
    const hr = Number(gap.start.slice(11, 13));
    setHourRange([Math.max(6, hr - 2), Math.min(23, hr + 2)]);
    setActiveIncidentId(null);
    setGranularity("1m");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleHeatmapClick = (date: string, hour: number) => {
    setSelectedDate(date);
    setHourRange([Math.max(6, hour - 1), Math.min(23, hour + 2)]);
    setActiveIncidentId(null);
    setGranularity("1m");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleApplyChatAction = (action: DashboardFilterAction) => {
    if (action.selectedDate) {
      setSelectedDate(action.selectedDate);
    }
    if (action.hourRange) {
      setHourRange(action.hourRange);
    }
    if (action.incidentId && incidents10s[action.incidentId]) {
      setActiveIncidentId(action.incidentId);
    } else {
      setActiveIncidentId(null);
      if (action.selectedDate && action.selectedDate !== "ALL") {
        setGranularity("1m");
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReset = () => {
    setSelectedDate("ALL");
    setHourRange([6, 23]);
    setGranularity("10m");
    setActiveIncidentId(null);
  };

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b0f19]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff441f] font-black text-white shadow-lg shadow-[#ff441f]/30">
              R
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                Rappi Pulse · Store Availability
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick P0/P1 Alert Shortcuts */}
            <button
              onClick={() => handleInspectIncident(summary.incidents[0])}
              className="hidden items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 md:inline-flex cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Incidente P0 (-70.1%)
            </button>
            <button
              onClick={() => handleInspectIncident(summary.incidents[1])}
              className="hidden items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-300 transition hover:bg-orange-500/25 lg:inline-flex cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              Incidente P1 (-55.6%)
            </button>
            <button
              onClick={() => setChatOpen((open) => !open)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                chatOpen
                  ? "border-[#ff441f]/50 bg-[#ff441f]/15 text-[#ff6b4a] hover:bg-[#ff441f]/25"
                  : "border-slate-700 bg-slate-800 text-slate-100 hover:border-[#ff441f]/60"
              }`}
              title={chatOpen ? "Ocultar panel de chat" : "Abrir RappiOps AI"}
            >
              {chatOpen ? (
                <>
                  <PanelRightClose className="h-3.5 w-3.5" />
                  Ocultar IA
                </>
              ) : (
                <>
                  <PanelRightOpen className="h-3.5 w-3.5 text-[#ff6b4a]" />
                  RappiOps AI
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout: Responsive Dashboard Left + Collapsible Sticky Chatbot Right */}
      <div
        className={`mx-auto grid max-w-[1680px] grid-cols-1 gap-5 px-4 py-5 sm:px-6 transition-all duration-300 ${
          chatOpen ? "xl:grid-cols-[minmax(0,1fr)_410px]" : "xl:grid-cols-1"
        }`}
      >
        {/* Left: Dashboard Column */}
        <main className="space-y-5 min-w-0">
          {/* Interactive Filter Bar */}
          <section className="rounded-2xl border border-slate-800/80 bg-[#111827]/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Day Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-[#ff6b4a]" />
                  Día:
                </span>
                <button
                  onClick={() => handleSelectDate("ALL")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    selectedDate === "ALL"
                      ? "bg-[#ff441f] text-white"
                      : "bg-[#0b0f19] text-slate-300 border border-slate-800 hover:border-slate-600"
                  }`}
                >
                  Todos (11d)
                </button>
                {summary.dailySummary.map((d) => {
                  const isSel = selectedDate === d.date;
                  const hasCrit =
                    d.maxSeverity === "P0" || d.maxSeverity === "P1";
                  return (
                    <button
                      key={d.date}
                      onClick={() => handleSelectDate(d.date)}
                      className={`relative rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                        isSel
                          ? "bg-[#ff441f] text-white"
                          : "bg-[#0b0f19] text-slate-300 border border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      {d.label}
                      {hasCrit && !isSel && (
                        <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-rose-500 align-middle" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Hour Range Presets & Reset */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  Franja:
                </span>
                {HOUR_PRESETS.map((p) => {
                  const isActive =
                    hourRange[0] === p.range[0] && hourRange[1] === p.range[1];
                  return (
                    <button
                      key={p.label}
                      onClick={() => {
                        setHourRange(p.range);
                        setActiveIncidentId(null);
                      }}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                        isActive
                          ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                          : "bg-[#0b0f19] text-slate-400 border border-slate-800 hover:text-slate-200"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}

                {(selectedDate !== "ALL" ||
                  hourRange[0] !== 6 ||
                  hourRange[1] !== 23 ||
                  activeIncidentId) && (
                  <button
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* KPI Summary Row */}
          <KpiCards
            kpis={summary.kpis}
            etlAudit={summary.etlAudit}
            activeDay={activeDay}
          />

          {/* Main Time-Series Chart */}
          <AvailabilityChart
            data1m={timeseries1m}
            selectedDate={selectedDate}
            hourRange={hourRange}
            granularity={granularity}
            onGranularityChange={setGranularity}
            showBaseline={showBaseline}
            onToggleBaseline={() => setShowBaseline((b) => !b)}
            activeIncident={activeIncident}
            incidentPoints10s={activeIncidentPoints}
            onClearIncident={() => setActiveIncidentId(null)}
          />

          {/* Day x Hour Heatmap */}
          <HourlyHeatmap
            cells={summary.heatmap}
            days={summary.dailySummary}
            selectedDate={selectedDate}
            onCellClick={handleHeatmapClick}
          />

          {/* Daily Comparison + Hourly Circadian Profile */}
          <DailyAndHourlyCharts
            dailySummary={summary.dailySummary}
            hourlyProfile={summary.hourlyProfile}
            selectedDate={selectedDate}
            onSelectDate={handleSelectDate}
          />

          {/* Incidents, Telemetry Gaps & ETL Audit Table */}
          <IncidentsTable
            incidents={summary.incidents}
            gaps={summary.intradayGaps}
            etlAudit={summary.etlAudit}
            onInspectIncident={handleInspectIncident}
            onInspectGap={handleInspectGap}
            onAskAi={(prompt) => {
              setChatOpen(true);
              setQueuedPrompt(prompt);
            }}
          />
        </main>

        {/* Right: Collapsible Sticky Semantic Chatbot */}
        {chatOpen && (
          <div className="xl:sticky xl:top-[4.5rem] xl:self-start">
            <SemanticChatPanel
              selectedDate={selectedDate}
              hourRange={hourRange}
              queuedPrompt={queuedPrompt}
              onConsumeQueuedPrompt={() => setQueuedPrompt(null)}
              onApplyAction={handleApplyChatAction}
              onCollapse={() => setChatOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Floating Re-open Button when Chat is Collapsed */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-[#ff441f] px-4 py-3 text-xs font-bold text-white shadow-2xl shadow-[#ff441f]/40 transition hover:scale-105 hover:bg-[#e63b19] cursor-pointer"
        >
          <Bot className="h-4 w-4" />
          Abrir RappiOps AI
        </button>
      )}
    </div>
  );
}
