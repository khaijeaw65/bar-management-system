import { Description, FieldError, Input, Label, TextArea, TextField } from "@heroui/react";

interface EditorTextFieldProps {
  label: string;
  value: string;
  error?: string;
  hint?: string;
  suffix?: string;
  multiline?: boolean;
  /** `primary` (the field colour) on a raised panel such as the ขายตั๋ว section, where `secondary` would vanish. */
  variant?: "primary" | "secondary";
  onChange: (value: string) => void;
}

/** One text input of the editor with its label, hint and error. */
export function EditorTextField({ label, value, error, hint, suffix, multiline, variant = "secondary", onChange }: Readonly<EditorTextFieldProps>) {
  return (
    <TextField variant={variant} value={value} isInvalid={error !== undefined} onChange={onChange} className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        {multiline ? <TextArea rows={3} className="w-full" /> : <Input className="min-w-0 flex-1" />}
        {suffix ? <span className="shrink-0 text-small text-text-muted">{suffix}</span> : null}
      </div>
      {hint ? <Description>{hint}</Description> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
