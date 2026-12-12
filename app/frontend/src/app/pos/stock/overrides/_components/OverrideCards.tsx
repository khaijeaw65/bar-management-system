import { StockBadge } from "../../_components/StockBadge";
import type { OverrideView } from "../_lib/override-copy";
import { OverrideAction } from "./OverrideAction";

// 390 (P-9 bound): one card per claim with the table's fields, name first.
export function OverrideCards({ rows, onCheck }: Readonly<{ rows: OverrideView[]; onCheck: (id: string) => void }>) {
  return (
    <ul aria-label="ยังมีของ" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface-card px-3 py-2.5">
          <span className="flex items-start justify-between gap-2">
            <span className="text-body-strong">{row.name}</span>
            <StockBadge tone={row.badge.tone} label={row.badge.label} />
          </span>
          <span className="text-small tabular-nums text-text-muted">
            {row.who} · {row.when}
          </span>
          <span className="tabular-nums">{row.claim}</span>
          <span className="text-small tabular-nums text-text-muted">{row.result}</span>
          <span className="flex justify-end">
            <OverrideAction view={row} onCheck={() => onCheck(row.id)} />
          </span>
        </li>
      ))}
    </ul>
  );
}
