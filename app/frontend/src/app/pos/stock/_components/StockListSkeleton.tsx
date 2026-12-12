import { Skeleton } from "@heroui/react";

export function StockListSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดรายการสต็อก" className="flex flex-col gap-3">
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
  );
}
