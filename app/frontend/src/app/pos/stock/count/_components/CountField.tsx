import { FieldError, Input, TextField } from "@heroui/react";

interface CountFieldProps {
  label: string;
  suffix: string;
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}

/** One count input (board aria-label "{name} นับได้" / "{name} เศษ"), its unit beside it, the error under it. */
export function CountField({ label, suffix, value, error, onChange }: Readonly<CountFieldProps>) {
  return (
    <TextField aria-label={label} value={value} isInvalid={error !== null} onChange={onChange} className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input inputMode="decimal" placeholder="—" className="min-w-0 flex-1 border border-line bg-surface-input tabular-nums" />
        <span className="text-small text-text-muted">{suffix}</span>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
