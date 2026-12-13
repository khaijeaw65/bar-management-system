import { Button } from "@heroui/react";
import { CalendarDays, Plus } from "lucide-react";

// bk ·10.
export function BookingsEmpty({ today, onCreate }: Readonly<{ today: boolean; onCreate: () => void }>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <CalendarDays aria-hidden size={32} className="text-text-faint" />
      <h2 className="text-subhead">{today ? "วันนี้ยังไม่มีการจอง" : "ยังไม่มีการจองในช่วงนี้"}</h2>
      <p className="max-w-120 text-small text-text-muted">ลูกค้าโทร / แชทมา → กด จองโต๊ะ · คำขอจากหน้าเว็บจะขึ้นที่นี่ให้ยืนยัน</p>
      <Button className="mt-2" onPress={onCreate}>
        <Plus aria-hidden size={16} />
        จองโต๊ะ
      </Button>
    </div>
  );
}
