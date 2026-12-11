import { cn } from "@/lib/utils/cn";
import type { ContainerRowView, ExplainTarget } from "../_lib/loss-detail";
import { ExplainButton } from "./ExplainButton";
import { StockBadge } from "../../_components/StockBadge";

// CD-17 phone · 390 ·4: the same rows as cards.
export function ContainerCards({ rows, onExplain }: Readonly<{ rows: ContainerRowView[]; onExplain: (target: ExplainTarget) => void }>) {
  return (
    <ul aria-label="ภาชนะ" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.key} className="flex flex-col gap-1.5 rounded-card border border-line bg-surface-card px-3 py-2.5">
          <div className="flex justify-between gap-2">
            <span className="text-body-strong">{row.name}</span>
            <span className={cn("tabular-nums text-body-strong", row.danger && "text-text-danger")}>{row.unexplained}</span>
          </div>
          <span className="text-small tabular-nums text-text-muted">
            {row.opened} · {row.until} · ใช้ไป {row.used}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {row.badges.map((badge) => <StockBadge key={badge.label} tone={badge.tone} label={badge.label} />)}
            {row.explain ? <ExplainButton target={row.explain} onExplain={onExplain} /> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
