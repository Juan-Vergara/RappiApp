import {
  incidents10s,
  summaryData,
  timeseries1m,
} from "@/lib/analytics-engine";
import { DashboardClient } from "@/components/DashboardClient";

export default function HomePage() {
  return (
    <DashboardClient
      summary={summaryData}
      timeseries1m={timeseries1m}
      incidents10s={incidents10s}
    />
  );
}
