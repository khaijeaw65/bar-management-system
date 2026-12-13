"use client";

import { FieldError, Input, Label, Radio, RadioGroup, TextField } from "@heroui/react";
import { formatTHB } from "@/lib/utils/format";
import type { RefundForm, RefundMethod } from "./deposit";

/** P-5 / PS2: how the change goes back to the guest, recorded with the bill close (board `CO.refund`). */
export function RefundPanel({
  change,
  refund,
  error,
  onMethod,
  onNote,
}: Readonly<{
  change: string;
  refund: RefundForm;
  error: string | null;
  onMethod: (method: RefundMethod) => void;
  onNote: (note: string) => void;
}>) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line p-4">
      <p className="text-label">คืนเงินส่วนที่เหลือ {formatTHB(change)}</p>
      <RadioGroup aria-label="วิธีคืนเงิน" value={refund.method} onChange={(value) => onMethod(value === "cash" ? "cash" : "transfer")}>
        <RefundRadio value="transfer" label="โอนคืน" />
        <RefundRadio value="cash" label="คืนเงินสด" />
      </RadioGroup>
      <TextField value={refund.note} isInvalid={error !== null} maxLength={500} onChange={onNote} className="flex flex-col gap-1.5">
        <Label>หมายเหตุการคืน (ต้องใส่)</Label>
        <Input className="w-full" placeholder="เช่น โอนคืน KBank xxx-x-x1234" />
        {error ? <FieldError>{error}</FieldError> : null}
      </TextField>
      <p className="text-small text-text-muted">แคชเชียร์บันทึกได้ · เลือกวิธีและใส่หมายเหตุก่อนปิดบิล</p>
    </section>
  );
}

function RefundRadio({ value, label }: Readonly<{ value: RefundMethod; label: string }>) {
  return (
    <Radio value={value}>
      <Radio.Content>
        <Radio.Control>
          <Radio.Indicator />
        </Radio.Control>
        <Label>{label}</Label>
      </Radio.Content>
    </Radio>
  );
}
