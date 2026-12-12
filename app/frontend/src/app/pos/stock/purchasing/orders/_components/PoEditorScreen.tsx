"use client";

import { Button } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useStockItems } from "../../../_hooks/useStockItems";
import { ListError, ListSkeleton } from "../../_components/ListStates";
import { useSuppliers } from "../../_hooks/useSuppliers";
import { usePurchaseOrder } from "../_hooks/usePurchaseOrder";
import { PoEditor } from "./PoEditor";

// po·3: loads the PO (when not new), the suppliers and the stock items, then the editor.
export function PoEditorScreen({ id }: Readonly<{ id: string | null }>) {
  const router = useRouter();
  const order = usePurchaseOrder(id);
  const suppliers = useSuppliers();
  const items = useStockItems();
  const queries = [suppliers, items, ...(id === null ? [] : [order])];

  if (queries.some((query) => query.isError)) {
    return <ListError title="โหลดใบสั่งซื้อไม่สำเร็จ" onRetry={() => queries.forEach((query) => void query.refetch())} />;
  }
  if (!suppliers.data || !items.data || (id !== null && order.data === undefined)) return <ListSkeleton label="กำลังโหลดใบสั่งซื้อ" />;
  if (id !== null && order.data === null) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <h1 className="text-title">ไม่พบใบสั่งซื้อ</h1>
        <Button variant="secondary" onPress={() => router.push("/pos/stock/purchasing/orders")}>
          กลับไปใบสั่งซื้อ
        </Button>
      </div>
    );
  }
  const po = order.data ?? null;
  return <PoEditor key={po?.id ?? "new"} po={po} suppliers={suppliers.data} items={items.data} />;
}
