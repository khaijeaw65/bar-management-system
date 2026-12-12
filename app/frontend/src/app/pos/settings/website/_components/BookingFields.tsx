"use client";

import type { DraftErrors, DraftTextField, VenueDraft } from "../_hooks/venue-draft";
import { FormText } from "./FormText";

export function BookingFields({
  draft,
  errors,
  onChange,
}: Readonly<{ draft: VenueDraft; errors: DraftErrors; onChange: (key: DraftTextField, value: string) => void }>) {
  return (
    <div className="flex flex-col gap-5">
      <FormText
        label="มัดจำต่อคน (ค่าเริ่มสำหรับคำขอจากเว็บ)"
        value={draft.depositPerHead}
        error={errors.depositPerHead}
        hint="บาท · เว้นว่าง = ไม่เก็บมัดจำ"
        onChange={(value) => onChange("depositPerHead", value)}
      />
      <FormText
        label="รับจองล่วงหน้าได้"
        value={draft.bookingHorizonMonths}
        error={errors.bookingHorizonMonths}
        hint="เดือน (1–12)"
        onChange={(value) => onChange("bookingHorizonMonths", value)}
      />
      <FormText
        label="แสดงการจองบน POS ล่วงหน้า"
        value={draft.bookingShowBeforeMin}
        error={errors.bookingShowBeforeMin}
        hint="นาที · เตือนก่อนเวลาจอง 5 นาที และก่อนเวลาปล่อยโต๊ะ 5 นาที (ไม่ปล่อยโต๊ะเอง)"
        onChange={(value) => onChange("bookingShowBeforeMin", value)}
      />
    </div>
  );
}
