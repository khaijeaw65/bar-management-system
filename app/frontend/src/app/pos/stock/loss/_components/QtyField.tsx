import { FieldError, Input, Label, TextField } from "@heroui/react";

interface QtyFieldProps {
  label: string;
  suffix: string;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}

/** A decimal quantity with its unit beside it; the error sits under the field. */
export function QtyField({ label, suffix, value, error, onChange }: Readonly<QtyFieldProps>) {
  return (
    <TextField value={value} isInvalid={error !== null} onChange={onChange} className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input inputMode="decimal" className="min-w-0 flex-1 border border-line bg-surface-input tabular-nums" />
        <span className="text-small text-text-muted">{suffix}</span>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
