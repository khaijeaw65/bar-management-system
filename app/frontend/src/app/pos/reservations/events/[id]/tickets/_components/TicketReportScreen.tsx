"use client";

import { LoadError } from "@/components/ui/LoadError";
import { ApiError } from "@/lib/api/errors";
import { useEvents } from "../../../_hooks/useEvents";
import { useNow } from "../../../_hooks/useNow";
import { ReportRefusal } from "../../report/_components/ReportRefusal";
import { useTicketReport } from "../_hooks/useTicketReport";
import { isBeforeStart, reportTitle } from "../_lib/ticket-report";
import { TicketReportBody } from "./TicketReportBody";
import { TicketReportHeader } from "./TicketReportHeader";
import { TicketReportSkeleton } from "./TicketReportSkeleton";

interface ContentProps {
  query: ReturnType<typeof useTicketReport>;
  before: boolean;
}

function Content({ query, before }: Readonly<ContentProps>) {
  if (query.isPending) return <TicketReportSkeleton />;
  if (query.isSuccess) return <TicketReportBody report={query.data} before={before} />;
  if (query.error instanceof ApiError && query.error.status === 404) {
    return <ReportRefusal title="ไม่พบรายงานตั๋ว" reason="อีเวนต์นี้ไม่ได้ขายตั๋ว" />;
  }
  return (
    <LoadError
      title="โหลดรายงานตั๋วไม่สำเร็จ"
      description="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง · ตั๋วและการเช็กอินไม่หาย"
      onRetry={() => void query.refetch()}
    />
  );
}

// door·11–17, read-only.
export function TicketReportScreen({ id }: Readonly<{ id: string }>) {
  const report = useTicketReport(id);
  // The report carries no title or start time: the list the POS already holds does.
  const events = useEvents();
  const event = events.data?.find((entry) => entry.id === id);
  const now = useNow();

  return (
    <div className="flex flex-col gap-4">
      <TicketReportHeader title={reportTitle(event?.title)} />
      <Content query={report} before={isBeforeStart(event?.startsAt, now)} />
    </div>
  );
}
