import type { EventReport } from "@bar/contracts";
import { reportAlerts, reportTiles, summaryRows, weekRows, weeksHeading } from "../_lib/report-view";
import { ReportAlerts } from "./ReportAlerts";
import { ReportTiles } from "./ReportTiles";
import { SummaryCard } from "./SummaryCard";
import { WeeksCard } from "./WeeksCard";

export function ReportBody({ report }: Readonly<{ report: EventReport }>) {
  const heading = weeksHeading(report);
  return (
    <>
      <ReportAlerts alerts={reportAlerts(report)} />
      <ReportTiles tiles={reportTiles(report)} />
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <WeeksCard title={heading.title} window={heading.window} rows={weekRows(report)} />
        <SummaryCard rows={summaryRows(report)} />
      </div>
    </>
  );
}
