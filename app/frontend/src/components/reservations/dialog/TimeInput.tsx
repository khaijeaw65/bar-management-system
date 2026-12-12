import { FieldError, Label, TimeField } from "@heroui/react";
import { Time } from "@internationalized/date";

function toTime(value: string): Time {
  const [hours = 0, minutes = 0] = value.split(":").map(Number);
  return new Time(hours, minutes);
}

const two = (value: number) => String(value).padStart(2, "0");

interface TimeInputProps {
  label: string;
  value: string | null;
  error?: string;
  onChange: (value: string | null) => void;
}

/** A 24-hour HH:MM input; empty is null (P-4: an empty ปล่อยโต๊ะ = no release). */
export function TimeInput({ label, value, error, onChange }: Readonly<TimeInputProps>) {
  return (
    <TimeField
      value={value === null ? null : toTime(value)}
      hourCycle={24}
      shouldForceLeadingZeros
      isInvalid={error !== undefined}
      onChange={(time) => onChange(time ? `${two(time.hour)}:${two(time.minute)}` : null)}
    >
      <Label>{label}</Label>
      <TimeField.Group role="presentation" variant="secondary">
        <TimeField.Input>{(segment) => <TimeField.Segment segment={segment} />}</TimeField.Input>
      </TimeField.Group>
      {error ? <FieldError>{error}</FieldError> : null}
    </TimeField>
  );
}
