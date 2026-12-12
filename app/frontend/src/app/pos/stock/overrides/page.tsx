import { Suspense } from "react";
import { StockPageFallback } from "../_components/StockPageFallback";
import { OverridesScreen } from "./_components/OverridesScreen";

export default function StockOverridesPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<StockPageFallback current="overrides" label="กำลังโหลดรายการ ยังมีของ" />}>
        <OverridesScreen />
      </Suspense>
    </section>
  );
}
