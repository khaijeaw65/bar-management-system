import type { PnlItem } from "@bar/contracts";
import { ItemsRow } from "./ItemsRow";

const HEAD = "py-2 pr-3 text-right font-semibold";

// AC 6: on a phone only name, sold, profit and margin (board IT.cols).
export function ItemsTable({ rows }: Readonly<{ rows: readonly PnlItem[] }>) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface-card">
      <table aria-label="กำไรต่อเมนู" className="w-full table-fixed text-body-md">
        <thead className="bg-bg-sunken text-small text-text-faint">
          <tr>
            <th scope="col" className="py-2 pr-3 pl-3 text-left font-semibold">เมนู</th>
            <th scope="col" className={`${HEAD} w-16 md:w-24`}>ขาย (แก้ว)</th>
            <th scope="col" className={`${HEAD} hidden w-32 md:table-cell`}>รายได้</th>
            <th scope="col" className={`${HEAD} hidden w-28 md:table-cell`}>ต้นทุน/แก้ว</th>
            <th scope="col" className={`${HEAD} w-24 md:w-32`}>กำไรรวม</th>
            <th scope="col" className={`${HEAD} w-20 md:w-24`}>margin</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <ItemsRow key={item.menuItemId} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
