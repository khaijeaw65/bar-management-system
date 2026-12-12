"use client";

import { Alert } from "@heroui/react";
import { ArrowRightLeft } from "lucide-react";
import type { ReactNode } from "react";
import { effectLines } from "../../_lib/receipt-copy";
import type { ItemInfo } from "../../_lib/receipt-form";
import type { ReceiptFormState } from "../../_hooks/useReceiptForm";
import { PaymentFields } from "./PaymentFields";
import { ReceiptFooter } from "./ReceiptFooter";
import { ReceiptLines } from "./ReceiptLines";
import { ReceiptPhoto } from "./ReceiptPhoto";

interface ReceiptFormProps {
  form: ReceiptFormState;
  poNo: string | null;
  items: ItemInfo[];
  unpaidHint: string;
  head?: ReactNode;
  onCancel: () => void;
}

// receive·1–5 / cash-buy·1–4: lines left, การจ่ายเงิน right at ≥ lg; one column below (P-13).
export function ReceiptForm({ form, poNo, items, unpaidHint, head, onCancel }: Readonly<ReceiptFormProps>) {
  const show = form.tried && form.check.count > 0;
  return (
    <div className="flex flex-col gap-3.5">
      {show ? (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Title>ยังบันทึกไม่ได้ — แก้ {form.check.count} จุด</Alert.Title>
            {form.check.form ? <Alert.Description>{form.check.form}</Alert.Description> : null}
          </Alert.Content>
        </Alert>
      ) : null}
      {form.formError ? <p role="alert" className="text-small text-text-danger">{form.formError}</p> : null}
      {head}
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ReceiptLines form={form} items={items} />
        </div>
        <section aria-label="การจ่ายเงิน" className="flex flex-col gap-3.5 rounded-card bg-surface-card p-4">
          <h2 className="text-body-strong">การจ่ายเงิน</h2>
          <PaymentFields form={form} unpaidHint={unpaidHint} />
          <ReceiptPhoto photo={form.photo} disabled={form.pending} />
          <div className="flex gap-2 rounded-lg bg-bg-sunken p-3 text-small tabular-nums">
            <ArrowRightLeft aria-hidden size={16} className="mt-0.5 shrink-0 text-text-muted" />
            <ul className="flex flex-col gap-0.5">
              {effectLines(form.draft, poNo).map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
            </ul>
          </div>
        </section>
      </div>
      <ReceiptFooter cash={poNo === null} pending={form.pending} uploading={form.photo.state.status === "uploading"} onSave={form.save} onCancel={onCancel} />
    </div>
  );
}
