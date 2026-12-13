import { DateField, FieldError, Label } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";
import { TimeInput } from "@/components/reservations/dialog/TimeInput";
import type { RequestErrors, RequestValues } from "../../_lib/request-form";

interface TableWhenProps {
  values: RequestValues;
  errors: RequestErrors;
  onChange: (patch: Partial<RequestValues>) => void;
}

// วัน · เวลา as the booking dialog (WhenInputs.tsx): en-GB = day/month/year with Gregorian years.
export function TableWhen({ values, errors, onChange }: Readonly<TableWhenProps>) {
  return (
    <I18nProvider locale="en-GB">
      <div className="grid gap-3 sm:grid-cols-2">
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
      </div>
    </I18nProvider>
  );
}
