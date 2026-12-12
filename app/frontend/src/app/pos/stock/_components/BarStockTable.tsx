import type { StockListItem } from "@bar/contracts";
import type { ContainerOpener } from "../_hooks/useContainerOpen";
import { BarStockRow } from "./BarStockRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

interface BarStockTableProps {
  items: StockListItem[];
  opener: ContainerOpener;
  canOpen: boolean;
}

// CD-17 open·1 columns: ชื่อ · คงเหลือ · ภาชนะที่เปิดอยู่ · (button). Nothing links to the editor here.
export function BarStockTable({ items, opener, canOpen }: Readonly<BarStockTableProps>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="รายการสต็อก" className="w-full border-collapse md:table-fixed">
        <thead>
          <tr>
            <th scope="col" className={head}>
              ชื่อ
            </th>
            <th scope="col" className={`${head} text-right md:w-40`}>
              คงเหลือ
            </th>
            <th scope="col" className={head}>
              ภาชนะที่เปิดอยู่
            </th>
            <th scope="col" className={`${head} md:w-48`}>
              <span className="sr-only">เปิดของใหม่</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <BarStockRow key={item.id} item={item} opener={opener} canOpen={canOpen} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
