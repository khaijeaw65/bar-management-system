import { FieldError, Input, Label, TextField } from "@heroui/react";

interface NoteFieldProps {
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}

/** หมายเหตุ with its inline error (P-6, P-8); the server caps it at 500. */
export function NoteField({ value, error, onChange }: Readonly<NoteFieldProps>) {
  return (
    <TextField variant="secondary" value={value} isInvalid={error !== null} maxLength={500} onChange={onChange} className="flex flex-col gap-1.5">
      <Label>หมายเหตุ</Label>
      <Input className="w-full" />
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
