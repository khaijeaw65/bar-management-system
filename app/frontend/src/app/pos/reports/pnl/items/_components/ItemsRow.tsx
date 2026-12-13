import type { PnlItem } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { thb } from "../../_lib/money";

const CELL = "py-2.5 pr-3 text-right whitespace-nowrap tabular-nums";
const money = (amount: string | null) => (amount === null ? "—" : thb(amount));

export function ItemsRow({ item }: Readonly<{ item: PnlItem }>) {
  return (
    <tr className="border-t border-line-hairline">
      <th scope="row" className="min-w-0 py-2.5 pr-3 pl-3 text-left font-semibold">
        <span className="block truncate" title={item.name}>{item.name}</span>
        {item.hasRecipe ? null : <Chip size="sm" variant="soft" color="warning">ไม่มีสูตร</Chip>}
      </th>
      <td className={CELL}>{item.quantity.toLocaleString("en-US")}</td>
      <td className={`${CELL} hidden md:table-cell`}>{thb(item.revenue)}</td>
      <td className={`${CELL} hidden md:table-cell`}>{money(item.costPerUnit)}</td>
      <td className={CELL}>{money(item.profit)}</td>
      <td className={`${CELL} font-bold`}>{item.marginPct === null ? "—" : `${item.marginPct} %`}</td>
    </tr>
  );
}
