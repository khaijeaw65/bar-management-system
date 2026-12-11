import { FieldError, Input, Label, TextField } from "@heroui/react";
import { cn } from "@/lib/utils/cn";

interface FormFieldProps {
  label: string;
  value: string;
  error?: string | null;
  /** A visually hidden label: the line's own name already shows beside the field. */
  hideLabel?: boolean;
  prefix?: string;
  suffix?: string;
  numeric?: boolean;
  isDisabled?: boolean;
  placeholder?: string;
  className?: string;
  onChange: (value: string) => void;
}

/** One text input with its label, optional ฿ / unit beside it, and the error under it (FE-07: repeats on every form). */
export function FormField({ label, value, error, hideLabel, prefix, suffix, numeric, isDisabled, placeholder, className, onChange }: Readonly<FormFieldProps>) {
  return (
    <TextField value={value} isInvalid={Boolean(error)} isDisabled={isDisabled} onChange={onChange} className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label className={hideLabel ? "sr-only" : undefined}>{label}</Label>
      <div className="flex min-w-0 items-center gap-2">
        {prefix ? <span className="shrink-0 text-small text-text-muted">{prefix}</span> : null}
        <Input inputMode={numeric ? "decimal" : undefined} placeholder={placeholder} className={cn("min-w-0 flex-1", numeric && "tabular-nums")} />
        {suffix ? <span className="shrink-0 text-small text-text-muted">{suffix}</span> : null}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
