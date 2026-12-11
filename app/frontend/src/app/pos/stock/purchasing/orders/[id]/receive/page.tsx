export default async function ReceivePurchaseOrderPage({ params }: Readonly<PageProps<"/pos/stock/purchasing/orders/[id]/receive">>) {
  const { id } = await params;
  return <h1 className="text-title">รับของ · {id}</h1>;
}
