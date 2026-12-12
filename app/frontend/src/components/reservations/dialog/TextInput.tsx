import { FieldError, Input, Label, TextArea, TextField } from "@heroui/react";

interface TextInputProps {
  label: string;
  value: string;
  error?: string;
  multiline?: boolean;
  inputMode?: "numeric" | "decimal" | "tel";
  onChange: (value: string) => void;
}

/** One text input of the booking form with its label and error. */
export function TextInput({ label, value, error, multiline, inputMode, onChange }: Readonly<TextInputProps>) {
  return (
    <TextField variant="secondary" value={value} isInvalid={error !== undefined} onChange={onChange} className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {multiline ? <TextArea rows={2} className="w-full" /> : <Input inputMode={inputMode} className="w-full" />}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
