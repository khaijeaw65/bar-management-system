import { Suspense } from "react";
import { LossScreen } from "./_components/LossScreen";
import { LossSkeleton } from "./_components/LossStates";

// The period is read from the URL (useSearchParams), so the screen renders inside a Suspense boundary.
export default function StockLossPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<LossSkeleton />}>
        <LossScreen />
      </Suspense>
    </section>
  );
}
