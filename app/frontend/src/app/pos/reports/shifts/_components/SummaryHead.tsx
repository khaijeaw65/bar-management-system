import type { Shift } from "@bar/contracts";
import { buttonVariants } from "@heroui/react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { formatShortDate } from "@/lib/utils/business-date";
import { cn } from "@/lib/utils/cn";
import { ReviewBadge } from "./ReviewBadge";

// PAGES.summary: crumb, title by business date, review badge, back to the history.
export function SummaryHead({ shift }: Readonly<{ shift: Shift }>) {
  const date = formatShortDate(shift.businessDate);
  return (
    <header className="flex flex-col items-start gap-2 border-b border-line-hairline pb-3 sm:flex-row sm:items-center">
      <Link href="/pos/reports/shifts" aria-label="กลับไปประวัติกะ" className={cn(buttonVariants({ variant: "ghost", isIconOnly: true }), "shrink-0")}>
        <ArrowLeft aria-hidden size={18} />
      </Link>
      <div className="flex w-full min-w-0 flex-1 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-faint">
          {`รายงาน › ประวัติกะ › กะ ${date}`}
        </nav>
        <h1 className="truncate text-title">{`สรุปกะ · ${date}`}</h1>
      </div>
      {shift.closedAt === null ? null : <ReviewBadge isReviewed={shift.reviewedAt !== null} />}
    </header>
  );
}
