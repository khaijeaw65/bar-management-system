import { ReceiveScreen } from "./_components/ReceiveScreen";

export default async function ReceivePurchaseOrderPage({ params }: Readonly<PageProps<"/pos/stock/purchasing/orders/[id]/receive">>) {
  const { id } = await params;
  return <ReceiveScreen id={id} />;
}
