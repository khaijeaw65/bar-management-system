"use client";

import { FieldError, Input, Label, TextField } from "@heroui/react";

// One numeric input with its unit after it; the editor has six of them (FE-07: same config 2+ times).
export function AmountField({
  label,
  ariaLabel,
  value,
  suffix,
  placeholder = "0",
  error,
  onChange,
}: Readonly<{
  label?: string;
  ariaLabel?: string;
  value: string;
  suffix: string;
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}>) {
  return (
    <TextField aria-label={ariaLabel} value={value} isInvalid={error !== undefined} inputMode="decimal" onChange={onChange}>
      {label ? <Label>{label}</Label> : null}
      <div className="flex w-full min-w-0 items-center gap-2">
        <Input placeholder={placeholder} className="min-w-0 flex-1" />
        <span className="shrink-0 text-small text-text-muted">{suffix}</span>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
