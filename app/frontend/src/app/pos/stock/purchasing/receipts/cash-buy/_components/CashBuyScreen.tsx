"use client";

import type { StockListItem, Supplier } from "@bar/contracts";
import { useRouter } from "next/navigation";
import { generateUuid } from "@/lib/utils/uuid";
import { useStockItems } from "../../../../_hooks/useStockItems";
import { ListError, ListSkeleton } from "../../../_components/ListStates";
import { PageHeader } from "../../../_components/PageHeader";
import { ReceiptForm } from "../../../_components/receipt/ReceiptForm";
import { useReceiptForm } from "../../../_hooks/useReceiptForm";
import { useSuppliers } from "../../../_hooks/useSuppliers";
import { cashDraft, type ItemInfo } from "../../../_lib/receipt-form";
import { ShopPicker } from "./ShopPicker";

const infoOf = (item: StockListItem): ItemInfo => ({
  inventoryItemId: item.id,
  name: item.name,
  unit: item.unit,
  containerName: item.containerName,
  containerSize: item.containerSize,
  purchaseUnit: item.purchaseUnit,
  unitsPerPurchase: item.unitsPerPurchase,
});

// cash-buy·1–4 (journey-2): ร้าน, stock and expense lines, paid in cash by default (P-8).
export function CashBuyScreen() {
  const suppliers = useSuppliers();
  const items = useStockItems();
  if (suppliers.isError || items.isError) {
    return <ListError title="โหลดข้อมูลไม่สำเร็จ" onRetry={() => { void suppliers.refetch(); void items.refetch(); }} />;
  }
  if (!suppliers.data || !items.data) return <ListSkeleton label="กำลังโหลด" />;
  return <CashBuyForm suppliers={suppliers.data} items={items.data.map(infoOf)} />;
}

function CashBuyForm({ suppliers, items }: Readonly<{ suppliers: Supplier[]; items: ItemInfo[] }>) {
  const router = useRouter();
  const form = useReceiptForm(cashDraft(generateUuid()), null);

  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader back="/pos/stock/purchasing/receipts" crumb="จัดซื้อ › รับของ / ใบเสร็จ › ซื้อหน้าร้าน" title="ซื้อหน้าร้าน" />
      <ReceiptForm
        form={form}
        poNo={null}
        items={items}
        unpaidHint="ใส่วันครบกำหนด"
        head={<ShopPicker suppliers={suppliers} value={form.draft.supplierId} disabled={form.pending} onChange={(supplierId) => form.update({ supplierId })} />}
        onCancel={() => router.push("/pos/stock/purchasing/receipts")}
      />
    </div>
  );
}
