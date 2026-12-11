import { StockEditorScreen } from "../_components/StockEditorScreen";

export default async function EditStockItemPage({ params }: Readonly<PageProps<"/pos/stock/[id]">>) {
  const { id } = await params;
  return <StockEditorScreen id={id} />;
}
