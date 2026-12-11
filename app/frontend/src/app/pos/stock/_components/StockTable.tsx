import type { InventoryItem } from "@bar/contracts";
import { StockRow } from "./StockRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

// A plain semantic table: rows open the editor through the name link, nothing in a row is selectable.
export function StockTable({ items }: Readonly<{ items: InventoryItem[] }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="รายการสต็อก" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={head}>
              ชื่อ
            </th>
            <th scope="col" className={`${head} hidden w-44 md:table-cell`}>
              หมวด
            </th>
            <th scope="col" className={`${head} w-44 text-right`}>
              คงเหลือ
            </th>
            <th scope="col" className={`${head} w-28`}>
              สถานะ
            </th>
            <th scope="col" className={`${head} hidden w-36 md:table-cell`}>
              ปิดขายเมื่อหมด
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <StockRow key={item.id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
