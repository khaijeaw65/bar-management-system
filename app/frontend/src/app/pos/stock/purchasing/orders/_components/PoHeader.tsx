import type { PurchaseOrder } from "@bar/contracts";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { ToneBadge } from "../../_components/ToneBadge";
import { PO_STATUS } from "../../_lib/labels";

// Board page head (Screen.dc.html:82-91): back, breadcrumb, title, status badge.
export function PoHeader({ po }: Readonly<{ po: PurchaseOrder | null }>) {
  const status = po ? PO_STATUS[po.status] : null;
  return (
    <div className="flex items-center gap-2 border-b border-line-hairline pb-3">
      <Link href="/pos/stock/purchasing/orders" aria-label="ย้อนกลับ" className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-surface-press">
        <ChevronLeft aria-hidden size={20} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-muted">
          จัดซื้อ › ใบสั่งซื้อ › {po ? po.poNo : "ใหม่"}
        </nav>
        <h1 className="truncate text-title">{po ? `${po.poNo} · ${po.supplierName}` : "ใบสั่งซื้อใหม่"}</h1>
      </div>
      {status ? <ToneBadge tone={status.tone} label={status.label} /> : null}
    </div>
  );
}
