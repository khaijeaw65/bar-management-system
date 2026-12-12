import { Skeleton } from "@heroui/react";

export function ReportSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดรายงานอีเวนต์" className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-24 w-full rounded-card" />
        ))}
      </div>
      <Skeleton className="h-60 w-full rounded-card" />
    </div>
  );
}
