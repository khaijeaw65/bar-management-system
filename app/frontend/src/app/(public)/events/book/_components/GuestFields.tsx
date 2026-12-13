import type { RequestErrors, RequestValues } from "../../_lib/request-form";
import { FormTextField } from "./FormTextField";

interface GuestFieldsProps {
  values: RequestValues;
  errors: RequestErrors;
  onChange: (patch: Partial<RequestValues>) => void;
}

/** ชื่อ · เบอร์โทร · จำนวนคน — autofill hints, never the URL or storage (P-11). */
export function GuestFields({ values, errors, onChange }: Readonly<GuestFieldsProps>) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <FormTextField label="ชื่อ" value={values.name} error={errors.name} autoComplete="name" onChange={(name) => onChange({ name })} />
      <FormTextField
        label="เบอร์โทร"
        value={values.phone}
        error={errors.phone}
        inputMode="tel"
        autoComplete="tel"
        onChange={(phone) => onChange({ phone })}
      />
      <FormTextField
        label="จำนวนคน"
        value={values.headcount}
        error={errors.headcount}
        inputMode="numeric"
        onChange={(headcount) => onChange({ headcount })}
      />
    </div>
  );
}
