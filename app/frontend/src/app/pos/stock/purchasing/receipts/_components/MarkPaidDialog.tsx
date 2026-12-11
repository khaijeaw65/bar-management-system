"use client";

import type { Receipt } from "@bar/contracts";
import { Button, DateField, FieldError, Label, Modal } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { Check, Landmark } from "lucide-react";
import { useState } from "react";
import { I18nProvider } from "react-aria-components";
import { formatTHB } from "@/lib/utils/format";
import { paidAtOf } from "../../_lib/dates";
import { METHOD_LABELS, paymentView, receiptLabel } from "../../_lib/labels";

interface MarkPaidDialogProps {
  receipt: Receipt;
  today: string;
  pending: boolean;
  onSave: (body: { paidAt?: string }) => void;
  onClose: () => void;
}

// receipts·3 (Screen.dc.html:335-346): the pay date only (default today, never after it); the method stays (PS2).
export function MarkPaidDialog({ receipt, today, pending, onSave, onClose }: Readonly<MarkPaidDialogProps>) {
  const [date, setDate] = useState<string | null>(today);
  const future = date !== null && date > today;
  const summary = [receiptLabel(receipt), receipt.supplierName ?? "—", formatTHB(receipt.total), paymentView(receipt, today).label].join(" · ");

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Container size="md">
        <Modal.Dialog aria-label="บันทึกจ่ายเงิน">
          <div className="flex flex-col gap-3">
            <Modal.Heading className="text-title">บันทึกจ่ายเงิน</Modal.Heading>
            <p className="text-text-muted tabular-nums">{summary}</p>
            <p className="flex items-center gap-2 rounded-lg bg-bg-sunken p-3 text-small">
              <Landmark aria-hidden size={16} className="shrink-0" />
              วิธีจ่ายตามใบรับ: {METHOD_LABELS[receipt.paymentMethod]} — แก้ไม่ได้ (ใบรับแก้ได้เฉพาะวันที่จ่าย)
            </p>
            <I18nProvider locale="en-GB">
              <DateField defaultValue={parseDate(today)} maxValue={parseDate(today)} isInvalid={future} onChange={(value) => setDate(value ? value.toString() : null)}>
                <Label>วันที่จ่าย</Label>
                <DateField.Group role="presentation">
                  <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
                </DateField.Group>
                {future ? <FieldError>วันที่จ่ายต้องไม่เกินวันนี้</FieldError> : null}
              </DateField>
            </I18nProvider>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
              <Button fullWidth isDisabled={pending || date === null || future} onPress={() => date && onSave(paidAtOf(date, today))}>
                <Check aria-hidden size={16} />
                บันทึกจ่ายแล้ว
              </Button>
            </div>
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
