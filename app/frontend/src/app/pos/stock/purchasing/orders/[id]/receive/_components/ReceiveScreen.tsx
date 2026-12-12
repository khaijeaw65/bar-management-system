"use client";

import type { PurchaseOrder, Supplier } from "@bar/contracts";
import { useRouter } from "next/navigation";
import { addDays, formatShortDate } from "@/lib/utils/business-date";
import { ListError, ListSkeleton } from "../../../../_components/ListStates";
import { PageHeader } from "../../../../_components/PageHeader";
import { ReceiptForm } from "../../../../_components/receipt/ReceiptForm";
import { ToneBadge } from "../../../../_components/ToneBadge";
import { useReceiptForm } from "../../../../_hooks/useReceiptForm";
import { useSuppliers } from "../../../../_hooks/useSuppliers";
import { bangkokDateOf, bangkokToday } from "../../../../_lib/dates";
import { receiveDraft } from "../../../../_lib/receipt-form";
import { usePurchaseOrder } from "../../../_hooks/usePurchaseOrder";
import { ClosedPo } from "./ClosedPo";

// receive·1–5: the PO's lines with real quantities and prices (P-8). A draft PO may be received too (it is marked sent).
export function ReceiveScreen({ id }: Readonly<{ id: string }>) {
  const order = usePurchaseOrder(id);
  const suppliers = useSuppliers();
  if (order.isError || suppliers.isError) {
    return <ListError title="โหลดใบสั่งซื้อไม่สำเร็จ" onRetry={() => { void order.refetch(); void suppliers.refetch(); }} />;
  }
  if (!order.data || !suppliers.data) {
    return order.data === null ? <h1 className="py-16 text-center text-title">ไม่พบใบสั่งซื้อ</h1> : <ListSkeleton label="กำลังโหลดใบสั่งซื้อ" />;
  }
  if (order.data.status !== "draft" && order.data.status !== "sent") return <ClosedPo id={order.data.id} poNo={order.data.poNo} />;
  return <ReceiveForm po={order.data} supplier={suppliers.data.find((entry) => entry.id === order.data?.supplierId)} />;
}

function ReceiveForm({ po, supplier }: Readonly<{ po: PurchaseOrder; supplier: Supplier | undefined }>) {
  const router = useRouter();
  const credit = supplier ? supplier.creditDays : null;
  const form = useReceiptForm(receiveDraft(po, credit, bangkokToday(), addDays), po.poNo);
  const editor = `/pos/stock/purchasing/orders/${po.id}` as const;

  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader
        back={editor}
        crumb={`จัดซื้อ › ใบสั่งซื้อ › ${po.poNo} › รับของ`}
        title={`รับของ · ${po.poNo}`}
        badge={po.sentAt ? <ToneBadge tone="accent" label={`ส่งแล้ว ${formatShortDate(bangkokDateOf(po.sentAt))}`} /> : null}
      />
      <ReceiptForm
        form={form}
        poNo={po.poNo}
        items={[]}
        unpaidHint={credit !== null && credit > 0 ? `เครดิต ${credit} วันของผู้ขายนี้ · ครบกำหนด = วันรับของ + ${credit} วัน` : "ใส่วันครบกำหนด"}
        onCancel={() => router.push(editor)}
      />
    </div>
  );
}
