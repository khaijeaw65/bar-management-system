import { Suspense } from "react";
import { LossDetailScreen } from "../_components/LossDetailScreen";
import { StockSkeleton } from "../../_components/StockStates";

export default async function StockLossDetailPage({ params }: Readonly<PageProps<"/pos/stock/loss/[id]">>) {
  const { id } = await params;
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<StockSkeleton label="กำลังโหลดรายงานของหาย" />}>
        <LossDetailScreen id={id} />
      </Suspense>
    </section>
  );
}
