import { cn } from "@/lib/utils/cn";
import type { BuyerRow } from "../_lib/ticket-report";

const head = "border-b border-line px-3 py-2 text-label text-text-muted";
const cell = "border-b border-line-hairline px-3 py-2 align-middle";

// door·11; door·15 drops ชำระเมื่อ on a phone.
export function BuyersTable({ rows }: Readonly<{ rows: BuyerRow[] }>) {
  return (
    <div className="min-w-0 flex-1 overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ผู้ซื้อ" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(head, "text-left")}>ผู้ซื้อ</th>
            <th scope="col" className={cn(head, "w-14 text-right md:w-18")}>ใบ</th>
            <th scope="col" className={cn(head, "hidden w-44 text-left md:table-cell")}>ชำระเมื่อ</th>
            <th scope="col" className={cn(head, "w-20 text-right md:w-24")}>เข้างาน</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className={cell}>
                <div className="truncate font-semibold">{row.name}</div>
                <div className="truncate text-small text-text-muted">{row.phone}</div>
              </td>
              <td className={cn(cell, "text-right tabular-nums")}>{row.qty}</td>
              <td className={cn(cell, "hidden text-small text-text-muted md:table-cell")}>{row.paid}</td>
              <td className={cn(cell, "text-right tabular-nums")}>{row.checkedIn}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
