import type { PurchaseOrder } from "@bar/contracts";
import { PageHeader } from "../../_components/PageHeader";
import { ToneBadge } from "../../_components/ToneBadge";
import { PO_STATUS } from "../../_lib/labels";

export function PoHeader({ po }: Readonly<{ po: PurchaseOrder | null }>) {
  const status = po ? PO_STATUS[po.status] : null;
  return (
    <PageHeader
      back="/pos/stock/purchasing/orders"
      crumb={`จัดซื้อ › ใบสั่งซื้อ › ${po ? po.poNo : "ใหม่"}`}
      title={po ? `${po.poNo} · ${po.supplierName}` : "ใบสั่งซื้อใหม่"}
      badge={status ? <ToneBadge tone={status.tone} label={status.label} /> : null}
    />
  );
}
