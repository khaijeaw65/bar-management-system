import { Suspense } from "react";
import { LossDetailScreen } from "../_components/LossDetailScreen";
import { LossSkeleton } from "../_components/LossStates";

export default async function StockLossDetailPage({ params }: Readonly<PageProps<"/pos/stock/loss/[id]">>) {
  const { id } = await params;
  return (
    <section className="flex flex-col gap-4">
      <Suspense fallback={<LossSkeleton />}>
        <LossDetailScreen id={id} />
      </Suspense>
    </section>
  );
}
