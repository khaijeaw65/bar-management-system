"use client";

import type { ShiftDetail } from "@bar/contracts";
import { Button } from "@heroui/react";
import { CheckCheck, CircleCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { InfoLine } from "@/app/pos/shift/_components/InfoLine";
import { formatShortDateTime } from "@/lib/utils/business-date";
import { useReviewShift } from "../_hooks/useReviewShift";
import { reviewOf } from "../_lib/history";
import { ReviewDialog } from "./ReviewDialog";
import { SummaryCard } from "./SummaryCard";

// ·1 not reviewed → ตรวจทานกะนี้; ·3 reviewed → who and when, the note, no edit (first review wins, P-4).
export function ReviewCard({ detail }: Readonly<{ detail: ShiftDetail }>) {
  const [isOpen, setOpen] = useState(false);
  const reviewing = useReviewShift(detail, () => setOpen(false));
  const review = reviewOf(detail.shift);
  const unchecked = detail.summary.manualUnchecked;
  if (review) {
    const who = `ตรวจทานโดย ${review.by} · ${formatShortDateTime(review.at)}`;
    return (
      <SummaryCard title="ตรวจทานโดยเจ้าของ">
        <div className="flex items-start gap-2 rounded-btn bg-surface-raised px-3 py-2.5 text-small text-text-muted">
          <CircleCheck aria-hidden size={16} className="mt-0.5 shrink-0 text-success" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span title={who} className="truncate">{who}</span>
            {detail.shift.note ? <span className="break-words">{`บันทึก: ${detail.shift.note}`}</span> : null}
          </div>
        </div>
        <span className="text-small text-text-faint">ล็อกแล้ว — ไม่มีปุ่มแก้ไข</span>
      </SummaryCard>
    );
  }
  return (
    <SummaryCard title="ตรวจทานโดยเจ้าของ">
      <span className="text-small text-text-muted">ดูสรุปแล้วกดตรวจทาน — บันทึกว่าเจ้าของเห็นรายการที่ยังไม่ตรวจแล้ว</span>
      {unchecked > 0 ? (
        <InfoLine icon={TriangleAlert} tone="warning" text={`มีโอนที่ยังไม่ตรวจ ${unchecked} รายการ — ตรวจทานได้ รายการนั้นยังคงสถานะ ยังไม่ตรวจ`} />
      ) : null}
      <Button fullWidth onPress={() => setOpen(true)}>
        <CheckCheck aria-hidden size={16} />
        ตรวจทานกะนี้
      </Button>
      {isOpen ? <ReviewDialog detail={detail} isPending={reviewing.isPending} onReview={reviewing.review} onClose={() => setOpen(false)} /> : null}
    </SummaryCard>
  );
}
