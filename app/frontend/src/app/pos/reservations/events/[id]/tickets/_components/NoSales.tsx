import { Ticket } from "lucide-react";

// door·13.
export function NoSales() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="flex size-18 items-center justify-center rounded-full border border-line bg-surface-raised text-text-muted">
        <Ticket aria-hidden size={32} />
      </span>
      <h2 className="text-title">ยังไม่มีการขายตั๋ว</h2>
      <p className="max-w-115 text-text-muted">เผยแพร่อีเวนต์แบบขายตั๋วแล้วแชร์ลิงก์หน้าเว็บ — ตั๋วที่ขายได้จะขึ้นที่นี่</p>
    </div>
  );
}
