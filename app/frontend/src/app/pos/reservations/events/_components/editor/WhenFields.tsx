import { DateField, FieldError, Label } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";
import type { DraftErrors, EventDraft } from "../../_lib/form";
import { ClockField } from "./ClockField";

interface WhenFieldsProps {
  draft: EventDraft;
  errors: DraftErrors;
  onChange: (patch: Partial<EventDraft>) => void;
}

// P-4 / P-9. en-GB = day/month/year with Gregorian years.
export function WhenFields({ draft, errors, onChange }: Readonly<WhenFieldsProps>) {
  return (
    <I18nProvider locale="en-GB">
      <div className="grid gap-3 sm:grid-cols-3">
        <DateField
          value={draft.date === null ? null : parseDate(draft.date)}
          isInvalid={errors.date !== undefined}
          shouldForceLeadingZeros
          onChange={(date) => onChange({ date: date ? date.toString() : null })}
        >
          <Label>วันที่</Label>
          <DateField.Group role="presentation" variant="secondary">
            <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
          </DateField.Group>
          {errors.date ? <FieldError>{errors.date}</FieldError> : null}
        </DateField>
        <ClockField label="เวลาเริ่ม" value={draft.start} error={errors.start} onChange={(start) => onChange({ start })} />
        <ClockField label="เวลาจบ" value={draft.end} error={errors.end} onChange={(end) => onChange({ end })} />
      </div>
    </I18nProvider>
  );
}
