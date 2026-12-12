"use client";

import type { ReorderItem } from "@bar/contracts";
import { formatStock } from "@/lib/stock/quantity";
import { formatShortDateTime } from "@/lib/utils/business-date";

interface ReorderSourceCellProps {
  item: ReorderItem;
}

// P-8 ที่มา cell: request → พนักงานแจ้ง + who/when/note; threshold → ระบบ + เตือนที่ (omitted when threshold is null).
export function ReorderSourceCell({ item }: Readonly<ReorderSourceCellProps>) {
  if (item.reason === "request" && item.request) {
    const who = item.request.requestedByName ?? "—";
    const when = formatShortDateTime(item.request.requestedAt);
    const note = item.request.note ? ` · "${item.request.note}"` : "";
    return (
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-small">พนักงานแจ้ง</span>
        <span className="truncate text-small text-text-muted">{`${who} ${when}${note}`}</span>
      </div>
    );
  }
  const thresholdText =
    item.lowStockThreshold !== null
      ? `เตือนที่ ${formatStock({ ...item, quantityOnHand: item.lowStockThreshold })}`
      : null;
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-small">ระบบ</span>
      {thresholdText ? <span className="truncate text-small text-text-muted">{thresholdText}</span> : null}
    </div>
  );
}
