import { StockBadge } from "../../_components/StockBadge";
import type { OverrideView } from "../_lib/override-copy";
import { OverrideAction } from "./OverrideAction";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line px-3 py-2.5 align-top";

// CD-17 override ·1: รายการ · ใคร · เมื่อ · ระบบ → บอกว่ามี · ผลตรวจ · (action).
export function OverrideTable({ rows, onCheck }: Readonly<{ rows: OverrideView[]; onCheck: (id: string) => void }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ยังมีของ" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={`${head} w-40`}>รายการ</th>
            <th scope="col" className={`${head} w-40`}>ใคร · เมื่อ</th>
            <th scope="col" className={head}>ระบบ → บอกว่ามี</th>
            <th scope="col" className={head}>ผลตรวจ</th>
            <th scope="col" className={`${head} w-44`}>
              <span className="sr-only">ตรวจ</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className={`${cell} text-left text-body-strong`}>{row.name}</th>
              <td className={cell}>
                <span className="flex flex-col gap-0.5">
                  <span>{row.who}</span>
                  <span className="text-small tabular-nums text-text-muted">{row.when}</span>
                </span>
              </td>
              <td className={`${cell} tabular-nums`}>{row.claim}</td>
              <td className={cell}>
                <span className="flex flex-col items-start gap-1">
                  <StockBadge tone={row.badge.tone} label={row.badge.label} />
                  <span className="text-small tabular-nums text-text-muted">{row.result}</span>
                </span>
              </td>
              <td className={`${cell} text-right`}>
                <OverrideAction view={row} onCheck={() => onCheck(row.id)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
