"use client";

import type { Receipt } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Ban, Banknote } from "lucide-react";
import { formatShortDate } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { ToneBadge } from "../../_components/ToneBadge";
import { bangkokDateOf } from "../../_lib/dates";
import { paymentView, receiptLabel } from "../../_lib/labels";

const cell = "border-b border-line-hairline px-3 py-3 align-middle";

interface ReceiptRowProps {
  receipt: Receipt;
  today: string;
  fresh: boolean;
  onPay: () => void;
  onCancel: () => void;
}

// P-11 row; the one just saved (?new=) is highlighted. Cancelled rows stay, with no actions (PG4).
export function ReceiptRow({ receipt, today, fresh, onPay, onCancel }: Readonly<ReceiptRowProps>) {
  const pay = paymentView(receipt, today);
  const open = receipt.cancelledAt === null;

  return (
    <tr aria-current={fresh ? "true" : undefined} className={cn(fresh && "bg-accent-soft")}>
      <td className={cn(cell, "text-small tabular-nums text-text-muted")}>{formatShortDate(bangkokDateOf(receipt.receivedAt))}</td>
      <th scope="row" className={cn(cell, "text-left text-body-strong font-normal tabular-nums")}>
        <span className="block truncate">{receipt.po ? receipt.po.poNo : "ซื้อหน้าร้าน"}</span>
      </th>
      <td className={cell}>
        <span className="block truncate">{receipt.supplierName ?? "—"}</span>
      </td>
      <td className={cn(cell, "text-right text-body-strong tabular-nums")}>{formatTHB(receipt.total)}</td>
      <td className={cell}>
        <div className="flex flex-col items-start gap-0.5">
          <ToneBadge tone={pay.tone} label={pay.label} />
          <span className="truncate text-small text-text-muted">{pay.sub}</span>
        </div>
      </td>
      <td className={cn(cell, "text-right")}>
        <div className="flex items-center justify-end gap-1.5">
          {open && !receipt.paid ? (
            <Button size="sm" variant="secondary" onPress={onPay}>
              <Banknote aria-hidden size={16} />
              จ่ายแล้ว
            </Button>
          ) : null}
          {open ? (
            <Button isIconOnly size="sm" variant="ghost" aria-label={`ยกเลิกใบรับ ${receiptLabel(receipt)}`} onPress={onCancel}>
              <Ban aria-hidden size={16} />
            </Button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}
