import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import type { LossRowView } from "../_lib/loss-copy";
import { lossDetailHref } from "../_lib/loss-period";
import { StockBadge } from "../../_components/StockBadge";

// CD-17 phone · 390 ·3: one card per item, the whole card opens the detail.
export function LossCards({ rows, search }: Readonly<{ rows: LossRowView[]; search: string }>) {
  return (
    <ul aria-label="ของหาย" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={lossDetailHref(row.id, search)}
            className="flex items-center gap-3 rounded-card border border-line bg-surface-card px-3 py-2.5"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-body-strong">{row.name}</span>
              <span className="text-small tabular-nums text-text-muted">
                {row.opened} · ใช้ไป {row.used}
              </span>
              <span className="flex flex-wrap gap-1">
                {row.badges.map((badge) => (
                  <StockBadge key={badge.label} tone={badge.tone} label={badge.label} />
                ))}
              </span>
            </span>
            <span className="flex flex-col items-end gap-0.5">
              <span className={cn("tabular-nums text-body-strong", row.danger && "text-text-danger")}>{row.unexplained}</span>
              <span className="tabular-nums text-small text-text-muted">{row.value}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
