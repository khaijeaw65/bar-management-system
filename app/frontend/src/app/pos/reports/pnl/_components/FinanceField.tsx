import { FieldError, Input, Label, TextField } from "@heroui/react";
import { cn } from "@/lib/utils/cn";

interface FinanceFieldProps {
  label: string;
  value: string;
  error?: string | null;
  suffix?: string;
  numeric?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}

/** A text input with its label, an optional unit beside it and the error under it (every finance form). */
export function FinanceField({ label, value, error, suffix, numeric, placeholder, onChange }: Readonly<FinanceFieldProps>) {
  return (
    <TextField value={value} isInvalid={Boolean(error)} onChange={onChange} className="flex min-w-0 flex-col gap-1.5">
      <Label>{label}</Label>
      <div className="flex min-w-0 items-center gap-2">
        <Input inputMode={numeric ? "decimal" : undefined} placeholder={placeholder} className={cn("min-w-0 flex-1", numeric && "tabular-nums")} />
        {suffix ? <span className="shrink-0 text-small text-text-muted">{suffix}</span> : null}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}
