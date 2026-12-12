import { cn } from "@/lib/utils/cn";
import type { VarianceRowView } from "../_lib/variance-view";

interface VarianceCardsProps {
  rows: VarianceRowView[];
  differing: number;
  total: string;
  totalNegative: boolean;
}

// phone · 390 variance: one card per line, the total last.
export function VarianceCards({ rows, differing, total, totalNegative }: Readonly<VarianceCardsProps>) {
  return (
    <ul aria-label="ผลต่าง" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-col gap-1 rounded-card border border-line bg-surface-card px-3 py-2.5">
          <span className="flex justify-between gap-2">
            <span className="text-body-strong">{row.name}</span>
            <span className={cn("text-body-strong tabular-nums", row.negative ? "text-text-danger" : "text-text-muted")}>{row.diff}</span>
          </span>
          <span className="text-small tabular-nums text-text-muted">
            นับ {row.counted} · ระบบ {row.system} · {row.value}
          </span>
        </li>
      ))}
      <li className="flex justify-between gap-2 rounded-card border border-line bg-bg-sunken px-3 py-2.5">
        <span className="text-body-strong">รวม {differing} รายการที่ต่าง</span>
        <span className={cn("text-body-strong tabular-nums", totalNegative && "text-text-danger")}>{total}</span>
      </li>
    </ul>
  );
}
