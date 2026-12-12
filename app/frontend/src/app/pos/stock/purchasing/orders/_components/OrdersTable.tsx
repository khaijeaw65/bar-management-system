import type { PurchaseOrder } from "@bar/contracts";
import { cn } from "@/lib/utils/cn";
import { OrderRow } from "./OrderRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

// Board PL.cols; fixed layout so supplier and item names truncate at 1024 (P-13).
export function OrdersTable({ rows }: Readonly<{ rows: PurchaseOrder[] }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ใบสั่งซื้อ" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(head, "w-28")}>เลขที่</th>
            <th scope="col" className={head}>ผู้ขาย</th>
            <th scope="col" className={cn(head, "w-40")}>สถานะ</th>
            <th scope="col" className={head}>รายการ</th>
            <th scope="col" className={cn(head, "w-32 text-right")}>ยอด</th>
            <th scope="col" className={cn(head, "w-24")}>วันที่</th>
            <th scope="col" className={cn(head, "w-10")}><span className="sr-only">เปิด</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
