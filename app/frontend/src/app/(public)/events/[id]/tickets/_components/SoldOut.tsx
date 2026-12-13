import { Button } from "@heroui/react";
import { RotateCw, TicketX } from "lucide-react";

/** Board buy·7. No capacity count: it is not public (§8). */
export function SoldOut({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-card border border-line-hairline bg-surface-card p-6 text-center">
      <TicketX aria-hidden className="size-8 text-text-faint" />
      <h2 className="text-title text-text-body">ตั๋วหมดแล้ว</h2>
      <p className="text-body text-text-muted">
        อาจมีที่ว่างกลับมาถ้าการถือที่หมดเวลา ลองอีกครั้งในอีกไม่กี่นาที · ไม่มีคิวรอ
      </p>
      <Button variant="secondary" onPress={onRetry}>
        <RotateCw aria-hidden className="size-4" />
        ลองอีกครั้ง
      </Button>
    </section>
  );
}
