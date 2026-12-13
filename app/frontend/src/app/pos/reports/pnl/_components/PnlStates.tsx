import type { PnlPeriod } from "@bar/contracts";
import { Skeleton } from "@heroui/react";
import type { LucideIcon } from "lucide-react";
import { UNIT_WORD } from "../_lib/period";

export function PnlSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      <Skeleton className="h-28 rounded-card" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-24 rounded-card" />)}
      </div>
      <Skeleton className="h-72 rounded-card" />
    </div>
  );
}

export function PnlEmpty({ icon: Icon, title, body }: Readonly<{ icon: LucideIcon; title: string; body: string }>) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="flex size-18 items-center justify-center rounded-full border border-line bg-surface-raised text-text-muted">
        <Icon aria-hidden size={28} />
      </span>
      <h2 className="text-title">{title}</h2>
      <p className="max-w-115 text-body-md text-text-muted">{body}</p>
    </div>
  );
}

/** P-10: the board ·9 copy, per unit. */
export function emptyCopy(period: PnlPeriod): { title: string; body: string } {
  const word = UNIT_WORD[period];
  return {
    title: period === "month" ? "ยังไม่มีข้อมูลเดือนนี้" : `ยังไม่มีข้อมูล${word}ที่เลือก`,
    body: `ร้านยังไม่มีออเดอร์หรือค่าใช้จ่ายใน${word}ที่เลือก — เลือก${word}ที่เปิดร้านแล้ว`,
  };
}
