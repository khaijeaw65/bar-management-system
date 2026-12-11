"use client";

import type { ReceiptPaymentMethod } from "@bar/contracts";
import { DateField, FieldError, Label } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";
import { METHOD_LABELS } from "../../_lib/labels";
import type { ReceiptFormState } from "../../_hooks/useReceiptForm";
import { RadioRow } from "./RadioRow";

const METHODS: ReceiptPaymentMethod[] = ["transfer", "cash"];

// Board การจ่ายเงิน card: paid / unpaid, method, and the due date while unpaid (P-8).
export function PaymentFields({ form, unpaidHint }: Readonly<{ form: ReceiptFormState; unpaidHint: string }>) {
  const { draft } = form;
  const dueError = form.tried ? form.check.due : null;

  return (
    <>
      <RadioRow
        label="สถานะการจ่าย"
        name="paid"
        value={draft.paid ? "paid" : "unpaid"}
        disabled={form.pending}
        options={[
          { value: "unpaid", label: "ยังไม่จ่าย", description: unpaidHint },
          { value: "paid", label: "จ่ายแล้ว" },
        ]}
        onChange={(value) => form.update({ paid: value === "paid" })}
      />
      <RadioRow
        label="วิธีจ่าย"
        name="method"
        value={draft.method}
        disabled={form.pending}
        options={METHODS.map((method) => ({ value: method, label: METHOD_LABELS[method] }))}
        onChange={(method) => form.update({ method })}
      />
      {draft.paid ? null : (
        // en-GB = day/month/year with Gregorian years (CustomRange note).
        <I18nProvider locale="en-GB">
          <DateField
            value={draft.due ? parseDate(draft.due) : null}
            isInvalid={dueError !== null}
            isDisabled={form.pending}
            onChange={(value) => form.update({ due: value ? value.toString() : null })}
          >
            <Label>ครบกำหนดจ่าย</Label>
            <DateField.Group role="presentation">
              <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
            </DateField.Group>
            {dueError ? <FieldError>{dueError}</FieldError> : null}
          </DateField>
        </I18nProvider>
      )}
    </>
  );
}
