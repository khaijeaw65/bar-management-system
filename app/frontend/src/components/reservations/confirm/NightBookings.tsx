import type { Reservation } from "@bar/contracts";
import { Button } from "@heroui/react";
import { CalendarArrowUp, X } from "lucide-react";
import type { OverlapItem } from "@/lib/reservations/confirm";

interface NightBookingsProps {
  items: OverlapItem[];
  onCancel: (row: Reservation) => void;
  onMove: (row: Reservation) => void;
}

// bk whole-bar overlaps (P-6, board OV): "19:30 · คุณพี" over "T4 · มัดจำ ฿400 จ่ายแล้ว"; below 640 px the buttons drop
// under the text (pos390 ·10). Arrived bookings and ones only the server named are listed without buttons.
export function NightBookings({ items, onCancel, onMove }: Readonly<NightBookingsProps>) {
  return (
    <div className="flex flex-col gap-2 rounded-card bg-surface-card p-3">
      <p className="text-label text-text-muted">การจองโต๊ะคืนนั้น (เวลา · ชื่อ · ที่นั่ง · มัดจำ)</p>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col">
              <span className="font-semibold tabular-nums">{item.head}</span>
              <span className="text-small text-text-muted">{item.detail}</span>
            </div>
            {item.actionable ? <ItemActions row={item.actionable} onCancel={onCancel} onMove={onMove} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemActions({ row, onCancel, onMove }: Readonly<{ row: Reservation } & Omit<NightBookingsProps, "items">>) {
  return (
    <div className="flex shrink-0 gap-1.5">
      <Button size="sm" variant="secondary" onPress={() => onCancel(row)}>
        <X aria-hidden size={16} />
        ยกเลิก
      </Button>
      <Button size="sm" variant="secondary" onPress={() => onMove(row)}>
        <CalendarArrowUp aria-hidden size={16} />
        ย้ายวัน
      </Button>
    </div>
  );
}
