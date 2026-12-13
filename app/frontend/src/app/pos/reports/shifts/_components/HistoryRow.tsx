import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { historyRow, type ClosedListItem } from "../_lib/history";
import { ReviewBadge } from "./ReviewBadge";

// ·4 table row from sm up, the phone · 390 card below it; the whole row opens the summary (AC 8).
export function HistoryRow({ item }: Readonly<{ item: ClosedListItem }>) {
  const row = historyRow(item);
  return (
    <li className="border-b border-line-hairline last:border-b-0">
      <Link
        href={`/pos/reports/shifts/${item.id}`}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-surface-raised sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)_minmax(0,8rem)_minmax(0,11rem)_auto]"
      >
        <div className="flex min-w-0 items-baseline gap-1.5 sm:flex-col sm:gap-0">
          <b className="shrink-0">{row.date}</b>
          <span className="truncate text-small text-text-faint">{row.shift}</span>
        </div>
        <div className="sm:hidden">
          <ReviewBadge isReviewed={row.isReviewed} />
        </div>
        <span className="col-span-2 truncate text-small text-text-muted sm:col-span-1" title={row.span}>
          {row.span}
        </span>
        <span className="tabular-nums sm:text-right">{row.total}</span>
        <div className="flex min-w-0 items-center justify-end gap-2 sm:justify-start">
          <span className="hidden sm:inline-flex">
            <ReviewBadge isReviewed={row.isReviewed} />
          </span>
          {row.sub ? <span className="truncate text-small text-text-faint" title={row.sub}>{row.sub}</span> : null}
        </div>
        <ChevronRight aria-hidden size={16} className="hidden text-text-faint sm:block" />
      </Link>
    </li>
  );
}
