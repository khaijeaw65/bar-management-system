import { Suspense } from "react";
import { ListSkeleton } from "../_components/ListStates";
import { OrdersScreen } from "./_components/OrdersScreen";

// The status chip is read from the URL (useSearchParams), so the screen renders inside a Suspense boundary.
export default function PurchaseOrdersPage() {
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<ListSkeleton label="กำลังโหลดใบสั่งซื้อ" />}>
        <OrdersScreen />
      </Suspense>
    </section>
  );
}
