import { Suspense } from "react";
import { ListSkeleton } from "../_components/ListStates";
import { ReceiptsScreen } from "./_components/ReceiptsScreen";

// ?new=<id> is read from the URL (useSearchParams), so the screen renders inside a Suspense boundary.
export default function PurchaseReceiptsPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<ListSkeleton label="กำลังโหลดใบรับของ" />}>
        <ReceiptsScreen />
      </Suspense>
    </section>
  );
}
