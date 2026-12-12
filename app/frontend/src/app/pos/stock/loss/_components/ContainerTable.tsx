import { cn } from "@/lib/utils/cn";
import type { ContainerRowView, ExplainTarget } from "../_lib/loss-detail";
import { ExplainButton } from "./ExplainButton";
import { StockBadge } from "../../_components/StockBadge";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line-hairline px-3 py-3 align-top";

// CD-17 detail·6: one row per measured container, oldest first, then the one open now.
export function ContainerTable({ rows, onExplain }: Readonly<{ rows: ContainerRowView[]; onExplain: (target: ExplainTarget) => void }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ภาชนะ" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={`${head} w-32`}>ภาชนะ</th>
            <th scope="col" className={head}>เปิดเมื่อ · โดย</th>
            <th scope="col" className={`${head} w-24 text-right`}>ใช้ไป</th>
            <th scope="col" className={`${head} w-32 text-right`}>หายไม่ทราบเหตุ</th>
            <th scope="col" className={head}>สัญญาณ / เหตุผล</th>
            <th scope="col" className={`${head} w-32`}><span className="sr-only">ทำรายการ</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className={cn(cell, "text-left text-body-strong")}>{row.name}</th>
              <td className={cell}>
                <span className="block tabular-nums">{row.opened}</span>
                <span className="block text-small text-text-muted">{row.until}</span>
              </td>
              <td className={cn(cell, "text-right tabular-nums")}>{row.used}</td>
              <td className={cn(cell, "text-right tabular-nums text-body-strong", row.danger ? "text-text-danger" : "text-text-body")}>{row.unexplained}</td>
              <td className={cell}>
                <div className="flex flex-wrap gap-1">
                  {row.badges.map((badge) => <StockBadge key={badge.label} tone={badge.tone} label={badge.label} />)}
                </div>
              </td>
              <td className={cell}>
                {row.explain ? <ExplainButton target={row.explain} onExplain={onExplain} /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
