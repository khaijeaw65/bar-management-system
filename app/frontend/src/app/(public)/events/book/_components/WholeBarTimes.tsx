import { I18nProvider } from "react-aria-components";
import { TimeInput } from "@/components/reservations/dialog/TimeInput";
import type { RequestErrors, RequestValues } from "../../_lib/request-form";

interface WholeBarTimesProps {
  values: RequestValues;
  errors: RequestErrors;
  onChange: (patch: Partial<RequestValues>) => void;
}

/** เวลา (เริ่ม – เลิก): an end at or before the start is the next morning (P-5). */
export function WholeBarTimes({ values, errors, onChange }: Readonly<WholeBarTimesProps>) {
  return (
    <I18nProvider locale="en-GB">
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-small text-text-muted">เวลา (เริ่ม – เลิก) · เลิกหลังเที่ยงคืน = เช้าวันถัดไป</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <TimeInput label="เวลาเริ่ม" value={values.start} error={errors.start} onChange={(start) => onChange({ start })} />
          <TimeInput label="เวลาเลิก" value={values.end} error={errors.end} onChange={(end) => onChange({ end })} />
        </div>
      </fieldset>
    </I18nProvider>
  );
}
