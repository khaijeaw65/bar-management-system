import { cn } from "@/lib/utils/cn";
import { StockBadge } from "../../_components/StockBadge";
import type { HistoryRowView } from "../_lib/history-copy";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line px-3 py-2.5 align-top";

// history ·1–2: เวลา · รายการ · ประเภท · จำนวน · โดย · อ้างอิง (no คงเหลือหลัง — Q2).
export function HistoryTable({ rows }: Readonly<{ rows: HistoryRowView[] }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ประวัติสต็อก" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={`${head} w-36`}>เวลา</th>
            <th scope="col" className={head}>รายการ</th>
            <th scope="col" className={`${head} w-32`}>ประเภท</th>
            <th scope="col" className={`${head} w-40 text-right`}>จำนวน</th>
            <th scope="col" className={head}>โดย · อ้างอิง</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className={`${cell} text-small tabular-nums text-text-muted`}>{row.at}</td>
              <td className={`${cell} text-body-strong`}>{row.item}</td>
              <td className={cell}>
                <StockBadge tone={row.type.tone} label={row.type.label} />
              </td>
              <td className={cn(cell, "text-right tabular-nums", row.increase ? "text-success-fg" : "text-text-primary")}>{row.qty}</td>
              <td className={cell}>
                <span className="flex flex-col gap-0.5">
                  <span>{row.by}</span>
                  <span className="text-small text-text-muted">{row.reference}</span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
