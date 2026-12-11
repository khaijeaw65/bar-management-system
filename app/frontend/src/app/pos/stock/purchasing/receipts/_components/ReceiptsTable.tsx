import type { Receipt } from "@bar/contracts";
import { cn } from "@/lib/utils/cn";
import { ReceiptRow } from "./ReceiptRow";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";

interface ReceiptsTableProps {
  rows: Receipt[];
  today: string;
  freshId: string | null;
  onPay: (receipt: Receipt) => void;
  onCancel: (receipt: Receipt) => void;
}

// Board RP.cols (no stats tiles, P-12); fixed layout so names truncate at 1024.
export function ReceiptsTable({ rows, today, freshId, onPay, onCancel }: Readonly<ReceiptsTableProps>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ใบรับของ" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(head, "w-24")}>วันที่</th>
            <th scope="col" className={cn(head, "w-32")}>ที่มา</th>
            <th scope="col" className={head}>ผู้ขาย / ร้าน</th>
            <th scope="col" className={cn(head, "w-32 text-right")}>ยอด</th>
            <th scope="col" className={cn(head, "w-48")}>การจ่าย</th>
            <th scope="col" className={cn(head, "w-40")}><span className="sr-only">ทำรายการ</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((receipt) => (
            <ReceiptRow key={receipt.id} receipt={receipt} today={today} fresh={receipt.id === freshId} onPay={() => onPay(receipt)} onCancel={() => onCancel(receipt)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
