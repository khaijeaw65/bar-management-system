"use client";

import type { PurchaseOrder } from "@bar/contracts";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatShortDate, formatShortDateTime } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { ToneBadge } from "../../_components/ToneBadge";
import { bangkokDateOf } from "../../_lib/dates";
import { PO_STATUS } from "../../_lib/labels";

const cell = "border-b border-line-hairline px-3 py-3 align-middle";

// P-4 row: the whole row opens the editor; the number is also a link, so the keyboard reaches it.
export function OrderRow({ order }: Readonly<{ order: PurchaseOrder }>) {
  const router = useRouter();
  const href = `/pos/stock/purchasing/orders/${order.id}` as const;
  const status = PO_STATUS[order.status];

  return (
    <tr className="cursor-pointer hover:bg-surface-press" onClick={() => router.push(href)}>
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <Link href={href} className="text-body-strong tabular-nums text-text-body" onClick={(event) => event.stopPropagation()}>
          {order.poNo}
        </Link>
      </th>
      <td className={cell}>
        <span className="block truncate">{order.supplierName}</span>
      </td>
      <td className={cell}>
        <div className="flex flex-col items-start gap-0.5">
          <ToneBadge tone={status.tone} label={status.label} />
          {order.sentAt && order.status !== "draft" ? <span className="text-small text-text-muted">ส่ง {formatShortDateTime(order.sentAt)}</span> : null}
        </div>
      </td>
      <td className={cell}>
        <span className="block truncate text-small text-text-muted">{order.lines.map((line) => line.itemName).join(" · ")}</span>
      </td>
      <td className={cn(cell, "text-right text-body-strong tabular-nums")}>{formatTHB(order.expectedTotal)}</td>
      <td className={cn(cell, "text-small tabular-nums text-text-muted")}>{formatShortDate(bangkokDateOf(order.createdAt))}</td>
      <td className={cn(cell, "text-text-faint")}>
        <ChevronRight aria-hidden size={16} />
      </td>
    </tr>
  );
}
