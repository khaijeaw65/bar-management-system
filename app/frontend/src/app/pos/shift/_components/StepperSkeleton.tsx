import { Skeleton } from "@heroui/react";

// close ·8: the stepper's shape while GET /shifts/current loads.
export function StepperSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-4 sm:flex-row" aria-busy="true" aria-label="กำลังโหลด">
      <div className="hidden w-55 shrink-0 flex-col gap-2 rounded-card border border-line bg-surface-card p-4 sm:flex xl:w-65">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-13 w-full rounded-btn" />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-card border border-line bg-surface-card p-4">
        <Skeleton className="h-5 w-60 rounded-btn" />
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-21 w-full rounded-btn" />
          ))}
        </div>
        <Skeleton className="h-38 w-full rounded-btn" />
      </div>
    </div>
  );
}
