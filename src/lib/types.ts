export interface Metadata {
  plotName: string;
  metricName: string;
  timezone: string;
  samplingIntervalSeconds: number;
  startTimestamp: string;
  endTimestamp: string;
  totalDays: number;
  generatedAt: string;
}

export interface EtlAudit {
  rawCsvFiles: number;
  ignoredMetadataFolder: string;
  duplicateFilesDetected: number;
  rawCellsRead: number;
  nullCells: number;
  overlappingTimestampsDeduplicated: number;
  overlappingValueConflicts: number;
  uniqueObservations10s: number;
  aggregatedPoints1m: number;
  overnightWindowsCount: number;
  intradayGapsCount: number;
  totalIntradayGapMinutes: number;
}

export interface GlobalKpis {
  peakVisibleStores: number;
  peakTimestamp: string;
  meanVisibleStores: number;
  medianVisibleStores: number;
  peakHoursAvgWeekday: number;
  peakHoursAvgWeekend: number;
  operationalHealthPct: number;
  totalIncidents: number;
  criticalIncidentsP0P1: number;
  totalIntradayGapMinutes: number;
}

export interface DailySummary {
  date: string;
  dayName: string;
  dayShort: string;
  label: string;
  isWeekend: boolean;
  isPartialDay: boolean;
  pointsCount: number;
  firstTimestamp: string;
  lastTimestamp: string;
  min: number;
  mean: number;
  median: number;
  max: number;
  peakTimestamp: string;
  peakHoursMean: number;
  healthScorePct: number;
  incidentCount: number;
  maxSeverity: "P0" | "P1" | "P2" | null;
  intradayGapCount: number;
  intradayGapMinutes: number;
}

export interface HourlyProfile {
  hour: number;
  label: string;
  count: number;
  min: number;
  p10: number;
  median: number;
  mean: number;
  p90: number;
  max: number;
}

export interface Incident {
  id: string;
  severity: "P0" | "P1" | "P2";
  severityLabel: string;
  title: string;
  notes: string;
  date: string;
  dayName: string;
  start: string;
  end: string;
  durationMinutes: number;
  minVisibleStores: number;
  minTimestamp: string;
  expectedBaseline: number;
  dropPct: number;
  storesLostAtPeak: number;
  affectedPoints10s: number;
}

export interface TelemetryGap {
  start: string;
  end: string;
  date: string;
  durationSeconds: number;
  durationMinutes: number;
  storesBefore: number;
  storesAfter: number;
}

export interface HeatmapCell {
  date: string;
  dayLabel: string;
  hour: number;
  avg: number | null;
  min: number | null;
  baseline: number;
  deltaPct: number | null;
  minDeltaPct?: number;
  status: "missing" | "critical" | "degraded" | "peak" | "normal";
}

export interface SummaryData {
  metadata: Metadata;
  etlAudit: EtlAudit;
  kpis: GlobalKpis;
  dailySummary: DailySummary[];
  hourlyProfile: HourlyProfile[];
  incidents: Incident[];
  intradayGaps: TelemetryGap[];
  overnightWindows: TelemetryGap[];
  heatmap: HeatmapCell[];
}

export interface TimeseriesPoint1m {
  t: string; // YYYY-MM-DDTHH:MM
  v: number; // avg visible stores
  min: number;
  max: number;
  b: number; // 1-min baseline median
  dp: number; // delta % vs baseline
  a: number; // 1 if anomaly else 0
}

export interface IncidentPoint10s {
  t: string;
  label: string;
  v: number;
  b: number;
}

export interface DashboardFilterAction {
  label: string;
  selectedDate?: string; // "ALL" or YYYY-MM-DD
  hourRange?: [number, number];
  incidentId?: string | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: "gemini" | "semantic-local";
  toolsUsed?: string[];
  action?: DashboardFilterAction;
  timestamp: string;
}
