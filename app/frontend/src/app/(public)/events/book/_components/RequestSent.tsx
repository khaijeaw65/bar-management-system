import { buttonVariants } from "@heroui/react";
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import type { RequestScope } from "../../_lib/request-form";

const COPY: Record<RequestScope, { title: string; text: string }> = {
  seats: {
    title: "ส่งคำขอแล้ว — รอยืนยัน",
    text: "ร้านจะยืนยันและแจ้งโต๊ะทางโทรศัพท์ / LINE · ถ้าต้องมัดจำ ร้านส่ง QR ให้ทางแชท (หน้าเว็บไม่รับชำระเงิน)",
  },
  whole_bar: {
    title: "ส่งคำขอแล้ว — รอเจ้าของติดต่อกลับ",
    text: "คำขอนี้ยังไม่ล็อกวัน · เจ้าของจะโทรคุยค่าเหมาร้านและมัดจำภายใน 1 วัน",
  },
};

/** AC 9 / 13: the form is gone; the summary carries the name, never the phone (P-11). */
export function RequestSent({ scope, summary }: Readonly<{ scope: RequestScope; summary: string }>) {
  const copy = COPY[scope];
  return (
    <section className="flex flex-col items-center gap-3 rounded-card border border-line-hairline bg-surface-card p-6 text-center">
      <CircleCheck aria-hidden className="size-10 text-text-accent" />
      <h1 className="text-title text-text-body">{copy.title}</h1>
      <p className="text-body text-text-muted">{copy.text}</p>
      <p className="rounded-card bg-surface-raised px-4 py-2 text-body-strong text-text-body">{summary}</p>
      <Link href="/events" className={cn(buttonVariants({ variant: "secondary" }), "mt-2 min-h-11")}>
        กลับหน้าร้าน
      </Link>
    </section>
  );
}
