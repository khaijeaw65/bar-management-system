import { Suspense } from "react";
import { StockPageFallback } from "../_components/StockPageFallback";
import { CountScreen } from "./_components/CountScreen";

export default function StockCountPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<StockPageFallback current="count" label="กำลังโหลดการนับ" />}>
        <CountScreen />
      </Suspense>
    </section>
  );
}
