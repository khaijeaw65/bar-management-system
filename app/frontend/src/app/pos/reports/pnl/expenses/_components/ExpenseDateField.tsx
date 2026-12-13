"use client";

import { DateField, Description, FieldError, Label } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";
import { formatThaiDate } from "../../_lib/months";

interface ExpenseDateFieldProps {
  value: string | null;
  error?: string;
  onChange: (date: string | null) => void;
}

// PS4: the month of the date is the month it counts in. Segments in en-GB order (MarkPaidDialog pattern); the line
// under them reads the date as the board does ("30 พ.ย. 2569", P-2 formatter).
export function ExpenseDateField({ value, error, onChange }: Readonly<ExpenseDateFieldProps>) {
  return (
    <I18nProvider locale="en-GB">
      <DateField value={value === null ? null : parseDate(value)} isInvalid={Boolean(error)} onChange={(next) => onChange(next ? next.toString() : null)}>
        <Label>วันที่</Label>
        <DateField.Group role="presentation">
          <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
        </DateField.Group>
        {value === null ? null : <Description>{formatThaiDate(value)}</Description>}
        {error ? <FieldError>{error}</FieldError> : null}
      </DateField>
    </I18nProvider>
  );
}
