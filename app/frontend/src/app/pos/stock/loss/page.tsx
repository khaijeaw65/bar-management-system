import { Suspense } from "react";
import { StockPageFallback } from "../_components/StockPageFallback";
import { LossScreen } from "./_components/LossScreen";

// The period is read from the URL (useSearchParams), so the screen renders inside a Suspense boundary.
export default function StockLossPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<StockPageFallback current="loss" label="กำลังโหลดรายงานของหาย" />}>
        <LossScreen />
      </Suspense>
    </section>
  );
}
