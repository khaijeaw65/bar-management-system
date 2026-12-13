import { FieldError, Input, Label, TextField } from "@heroui/react";
import type { BuyErrors, BuyValues } from "../_lib/buy-check";

interface BuyFieldsProps {
  values: BuyValues;
  errors: BuyErrors;
  onChange: (patch: Partial<BuyValues>) => void;
}

/** ชื่อ · เบอร์โทร — autofill hints only; neither is ever kept in the browser (P-3). */
export function BuyFields({ values, errors, onChange }: Readonly<BuyFieldsProps>) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <TextField
        variant="secondary"
        value={values.name}
        isInvalid={errors.name !== undefined}
        onChange={(name) => onChange({ name })}
        className="flex flex-col gap-1.5"
      >
        <Label>ชื่อ (ใช้ตรวจที่ประตู)</Label>
        <Input autoComplete="name" className="w-full" />
        {errors.name ? <FieldError>{errors.name}</FieldError> : null}
      </TextField>
      <TextField
        variant="secondary"
        value={values.phone}
        isInvalid={errors.phone !== undefined}
        onChange={(phone) => onChange({ phone })}
        className="flex flex-col gap-1.5"
      >
        <Label>เบอร์โทร</Label>
        <Input inputMode="tel" autoComplete="tel" className="w-full" />
        {errors.phone ? <FieldError>{errors.phone}</FieldError> : null}
      </TextField>
    </div>
  );
}
