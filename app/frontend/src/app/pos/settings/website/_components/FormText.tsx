"use client";

import { Description, FieldError, Input, Label, TextArea, TextField } from "@heroui/react";

export function FormText({
  label,
  value,
  error,
  hint,
  placeholder,
  multiline = false,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  error?: string;
  hint?: string;
  placeholder?: string;
  multiline?: boolean;
  onChange: (value: string) => void;
}>) {
  return (
    <TextField value={value} isInvalid={error !== undefined} onChange={onChange}>
      <Label>{label}</Label>
      {multiline ? <TextArea placeholder={placeholder} rows={4} /> : <Input placeholder={placeholder} />}
      {hint ? <Description>{hint}</Description> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
