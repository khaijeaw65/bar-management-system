import { cn } from "@/lib/utils/cn";
import { StockBadge } from "../../_components/StockBadge";
import type { HistoryRowView } from "../_lib/history-copy";

// 390 (P-9 bound): one card per movement with the table's fields, name first.
export function HistoryCards({ rows }: Readonly<{ rows: HistoryRowView[] }>) {
  return (
    <ul aria-label="ประวัติสต็อก" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-col gap-1 rounded-card border border-line bg-surface-card px-3 py-2.5">
          <span className="flex items-start justify-between gap-2">
            <span className="text-body-strong">{row.item}</span>
            <span className={cn("tabular-nums text-body-strong", row.increase ? "text-success-fg" : "text-text-primary")}>{row.qty}</span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <StockBadge tone={row.type.tone} label={row.type.label} />
            <span className="text-small tabular-nums text-text-muted">{row.at}</span>
          </span>
          <span className="text-small text-text-muted">
            {row.by} · {row.reference}
          </span>
        </li>
      ))}
    </ul>
  );
}
