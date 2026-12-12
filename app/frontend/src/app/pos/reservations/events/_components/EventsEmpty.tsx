import { Button } from "@heroui/react";
import { Calendar, Plus } from "lucide-react";

// cms·2.
export function EventsEmpty({ onCreate }: Readonly<{ onCreate: () => void }>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <Calendar aria-hidden size={32} className="text-text-faint" />
      <h2 className="text-subhead">ยังไม่มีอีเวนต์</h2>
      <p className="max-w-120 text-small text-text-muted">
        สร้างอีเวนต์แรก — เลือกชนิด (ขายตั๋ว · เปิดปกติ) และหมวด · งานเหมาร้านขึ้นเองเมื่อยืนยันการจอง
      </p>
      <Button className="mt-2" onPress={onCreate}>
        <Plus aria-hidden size={16} />
        สร้างอีเวนต์
      </Button>
    </div>
  );
}
