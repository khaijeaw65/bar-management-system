import type { LossRowView } from "../_lib/loss-copy";
import { lossDetailHref } from "../_lib/loss-period";
import { LossTableRow } from "./LossTableRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

// Fixed layout, so long names truncate at 1024 (CD-17 detail·8) instead of pushing the numbers off screen.
export function LossTable({ rows, search }: Readonly<{ rows: LossRowView[]; search: string }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ของหาย" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={head}>
              รายการ
            </th>
            <th scope="col" className={`${head} w-24`}>
              เปิดใหม่
            </th>
            <th scope="col" className={`${head} w-36 text-right lg:w-44`}>
              ใช้ไป / ควรได้
            </th>
            <th scope="col" className={`${head} w-32 text-right lg:w-40`}>
              หายไม่ทราบเหตุ
            </th>
            <th scope="col" className={`${head} w-40 text-right lg:w-48`}>
              มูลค่า
            </th>
            <th scope="col" className={`${head} w-36 lg:w-48`}>
              ต้องดู
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <LossTableRow key={row.id} row={row} href={lossDetailHref(row.id, search)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
