import type { ShiftDetail } from "@bar/contracts";
import { formatInstantClock } from "@/lib/utils/business-date";
import { CloseResultCard } from "./CloseResultCard";
import { ManualCard } from "./ManualCard";
import { MoneyCard } from "./MoneyCard";
import { ReviewCard } from "./ReviewCard";

// ·1 layout: the snapshot cards on the left, the owner's review beside them (stacked below lg and at 390).
export function ClosedSummary({ detail, closedAt, closedBy }: Readonly<{ detail: ShiftDetail; closedAt: string; closedBy: string }>) {
  const window = `${formatInstantClock(detail.shift.openedAt)} → ${formatInstantClock(closedAt)}`;
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <MoneyCard detail={detail} window={window} />
        <ManualCard detail={detail} />
        <CloseResultCard detail={detail} closedAt={closedAt} closedBy={closedBy} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:w-80 lg:shrink-0">
        <ReviewCard detail={detail} />
      </div>
    </div>
  );
}
