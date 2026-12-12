"use client";

import type { Receipt } from "@bar/contracts";
import { AlertDialog, Button } from "@heroui/react";
import { formatShortDate } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { bangkokDateOf } from "../../_lib/dates";
import { receiptLabel } from "../../_lib/labels";

// receipts·5 (Screen.dc.html:347-360) without the stock projection (P-12).
export function CancelReceiptDialog({ receipt, pending, onConfirm, onClose }: Readonly<{ receipt: Receipt; pending: boolean; onConfirm: () => void; onClose: () => void }>) {
  const sub = `${receipt.supplierName ?? "—"} · ${formatTHB(receipt.total)} · รับ ${formatShortDate(bangkokDateOf(receipt.receivedAt))}`;
  return (
    <AlertDialog.Root isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialog.Backdrop isDismissable={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>ยกเลิกใบรับ {receiptLabel(receipt)}?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-2">
              <p className="text-text-muted tabular-nums">{sub}</p>
              <p>ใบรับนี้ถูกทำเครื่องหมาย ยกเลิก — ประวัติยังอยู่ในรายการรับของ</p>
              <p className="text-small text-text-muted">ยกเลิกได้ถ้าไม่มีใบรับที่ใหม่กว่ารับของรายการเดียวกัน (D2)</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" isDisabled={pending} onPress={onClose}>ไม่ยกเลิก</Button>
              <Button variant="danger" isPending={pending} onPress={onConfirm}>ยกเลิกใบรับ</Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog.Root>
  );
}
