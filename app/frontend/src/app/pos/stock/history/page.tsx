import { Suspense } from "react";
import { StockPageFallback } from "../_components/StockPageFallback";
import { HistoryScreen } from "./_components/HistoryScreen";

// The filters are read from the URL (useSearchParams), so the screen renders inside a Suspense boundary.
export default function StockHistoryPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<StockPageFallback current="history" label="กำลังโหลดประวัติสต็อก" />}>
        <HistoryScreen />
      </Suspense>
    </section>
  );
}
