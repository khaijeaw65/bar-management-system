import { DateField, Description, FieldError, Label } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";

interface EarlyBirdFieldProps {
  /** The picked day, YYYY-MM-DD. */
  value: string | null;
  over: boolean;
  error?: string;
  onChange: (value: string | null) => void;
}

// P-3: the last day of early bird, in the same day-month-year segments as the event date (WhenFields).
export function EarlyBirdField({ value, over, error, onChange }: Readonly<EarlyBirdFieldProps>) {
  return (
    <I18nProvider locale="en-GB">
      <DateField
        value={value === null ? null : parseDate(value)}
        isInvalid={error !== undefined}
        shouldForceLeadingZeros
        onChange={(date) => onChange(date ? date.toString() : null)}
      >
        <Label>early bird ถึง</Label>
        <DateField.Group role="presentation" variant="primary">
          <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
        </DateField.Group>
        {over ? <Description>จบแล้ว</Description> : null}
        {error ? <FieldError>{error}</FieldError> : null}
      </DateField>
    </I18nProvider>
  );
}
