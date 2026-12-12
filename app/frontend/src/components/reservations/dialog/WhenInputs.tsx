import { DateField, FieldError, Label } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";
import type { BookingErrors, BookingValues } from "@/lib/reservations/form";
import { TimeInput } from "./TimeInput";

interface WhenInputsProps {
  values: BookingValues;
  errors: BookingErrors;
  onChange: (patch: Partial<BookingValues>) => void;
}

// P-4: วัน · เวลา · ปล่อยโต๊ะ. en-GB = day/month/year with Gregorian years (events editor precedent).
export function WhenInputs({ values, errors, onChange }: Readonly<WhenInputsProps>) {
  return (
    <I18nProvider locale="en-GB">
      <div className="grid gap-3 sm:grid-cols-3">
        <DateField
          value={values.date === null ? null : parseDate(values.date)}
          isInvalid={errors.date !== undefined}
          shouldForceLeadingZeros
          onChange={(date) => onChange({ date: date ? date.toString() : null })}
        >
          <Label>วัน</Label>
          <DateField.Group role="presentation" variant="secondary">
            <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
          </DateField.Group>
          {errors.date ? <FieldError>{errors.date}</FieldError> : null}
        </DateField>
        <TimeInput label="เวลา" value={values.start} error={errors.start} onChange={(start) => onChange({ start })} />
        <TimeInput label="ปล่อยโต๊ะ" value={values.release} error={errors.release} onChange={(release) => onChange({ release })} />
      </div>
    </I18nProvider>
  );
}
