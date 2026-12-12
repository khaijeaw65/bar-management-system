"use client";

import { LoadError } from "@/components/ui/LoadError";
import { useEvents } from "../../../_hooks/useEvents";
import { useEventReport } from "../_hooks/useEventReport";
import { reportRefusal, reportTitle } from "../_lib/report-view";
import { ReportBody } from "./ReportBody";
import { ReportHeader } from "./ReportHeader";
import { ReportRefusal } from "./ReportRefusal";
import { ReportSkeleton } from "./ReportSkeleton";

function ReportContent({ query }: Readonly<{ query: ReturnType<typeof useEventReport> }>) {
  if (query.isPending) return <ReportSkeleton />;
  if (query.isSuccess) return <ReportBody report={query.data} />;

  const refusal = reportRefusal(query.error);
  if (refusal) return <ReportRefusal title={refusal.title} reason={refusal.reason} />;
  return <LoadError onRetry={() => void query.refetch()} />;
}

// cms·11–·15.
export function ReportScreen({ id }: Readonly<{ id: string }>) {
  const report = useEventReport(id);
  // The report body carries no title: the list the POS already holds does.
  const events = useEvents();
  const eventTitle = events.data?.find((event) => event.id === id)?.title;

  return (
    <>
      <ReportHeader title={reportTitle(eventTitle, report.isSuccess ? report.data.startsAt : undefined)} />
      <ReportContent query={report} />
    </>
  );
}
