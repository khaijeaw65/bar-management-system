import { PoEditorScreen } from "../_components/PoEditorScreen";

export default async function PurchaseOrderPage({ params }: Readonly<PageProps<"/pos/stock/purchasing/orders/[id]">>) {
  const { id } = await params;
  return <PoEditorScreen id={id} />;
}
