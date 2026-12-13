"use client";

import { LoadError } from "@/components/ui/LoadError";
import { ApiError } from "@/lib/api/errors";
import { useShiftDetail } from "../_hooks/useShiftDetail";
import { ClosedSummary } from "./ClosedSummary";
import { SummaryHead } from "./SummaryHead";
import { OpenShiftNotice, SummaryNotFound, SummarySkeleton } from "./SummaryStates";

// closed · หลังร้าน ·1–·3, journey-2, phone · 390 summary (AC 9–11).
export function ShiftSummary({ id }: Readonly<{ id: string }>) {
  const query = useShiftDetail(id);
  if (query.isPending) return <SummarySkeleton />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) return <SummaryNotFound />;
    return <LoadError title="โหลดสรุปกะไม่สำเร็จ" description="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" onRetry={() => void query.refetch()} />;
  }
  const { shift } = query.data;
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <SummaryHead shift={shift} />
      {shift.closedAt === null || shift.closedByName === null ? (
        <OpenShiftNotice />
      ) : (
        <ClosedSummary detail={query.data} closedAt={shift.closedAt} closedBy={shift.closedByName} />
      )}
    </section>
  );
}
