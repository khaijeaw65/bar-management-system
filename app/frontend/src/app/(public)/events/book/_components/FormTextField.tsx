import { FieldError, Input, Label, TextArea, TextField } from "@heroui/react";

interface FormTextFieldProps {
  label: string;
  value: string;
  error?: string;
  multiline?: boolean;
  inputMode?: "numeric" | "tel";
  autoComplete?: string;
  onChange: (value: string) => void;
}

/** A labelled field whose error sits under it; React Aria wires `aria-invalid` and `aria-describedby` (P-13). */
export function FormTextField({ label, value, error, multiline, inputMode, autoComplete, onChange }: Readonly<FormTextFieldProps>) {
  return (
    <TextField variant="secondary" value={value} isInvalid={error !== undefined} onChange={onChange} className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {multiline ? (
        <TextArea rows={3} className="w-full" />
      ) : (
        <Input inputMode={inputMode} autoComplete={autoComplete} className="w-full" />
      )}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
