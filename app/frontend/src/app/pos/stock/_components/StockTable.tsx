import type { StockListItem } from "@bar/contracts";
import type { ContainerOpener } from "../_hooks/useContainerOpen";
import { useIsBelowXl } from "../_hooks/useIsBelowXl";
import { StockRow } from "./StockRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

// A plain semantic table (auto layout on phones so the name keeps its width, fixed from md): rows open the editor through the name link, nothing in a row is selectable.
interface StockTableProps {
  items: StockListItem[];
  opener: ContainerOpener;
  canOpen: boolean;
}

export function StockTable({ items, opener, canOpen }: Readonly<StockTableProps>) {
  const belowXl = useIsBelowXl();

  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="รายการสต็อก" className="w-full border-collapse md:table-fixed">
        <thead>
          <tr>
            <th scope="col" className={head}>
              ชื่อ
            </th>
            <th scope="col" className={`${head} hidden w-44 xl:table-cell`}>
              หมวด
            </th>
            <th scope="col" className={`${head} text-right md:w-44`}>
              คงเหลือ
            </th>
            <th scope="col" className={`${head} md:w-64 xl:w-80`}>
              ภาชนะที่เปิดอยู่
            </th>
            <th scope="col" className={`${head} md:w-28`}>
              สถานะ
            </th>
            <th scope="col" className={`${head} hidden w-36 xl:table-cell`}>
              ปิดขายเมื่อหมด
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <StockRow key={item.id} item={item} opener={opener} canOpen={canOpen} belowXl={belowXl} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
