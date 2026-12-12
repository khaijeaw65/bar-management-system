"use client";

import type { DraftErrors, DraftTextField, VenueDraft } from "../_hooks/venue-draft";
import { FormText } from "./FormText";

const AD_RULE = "ห้ามโฆษณาเครื่องดื่มแอลกอฮอล์บนหน้าเว็บ (พ.ร.บ.ควบคุมเครื่องดื่มแอลกอฮอล์ ม.32)";

// Label, placeholder (P-4 full URLs) and hint per field, in board order.
const FIELDS: ReadonlyArray<{ key: DraftTextField; label: string; placeholder?: string; hint?: string; multiline?: boolean; wide?: boolean }> = [
  { key: "name", label: "ชื่อร้าน" },
  { key: "tagline", label: "คำโปรย", hint: AD_RULE },
  { key: "aboutText", label: "เกี่ยวกับร้าน", hint: AD_RULE, multiline: true, wide: true },
  { key: "address", label: "ที่อยู่" },
  { key: "mapUrl", label: "ลิงก์แผนที่", placeholder: "https://maps.app.goo.gl/…" },
  { key: "phone", label: "เบอร์โทร (กดโทรได้)" },
  { key: "email", label: "อีเมล" },
  { key: "lineOaUrl", label: "LINE OA", placeholder: "https://line.me/R/ti/p/@theloftbar" },
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/theloftbar" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/theloftbar.ari" },
  { key: "gettingHereNote", label: "การเดินทาง / ที่จอดรถ", multiline: true, wide: true },
  {
    key: "privacyNotice",
    label: "ประกาศความเป็นส่วนตัว",
    hint: "แสดงที่ลิงก์ นโยบายความเป็นส่วนตัว ท้ายหน้าเว็บ",
    multiline: true,
    wide: true,
  },
];

export function ProfileFields({
  draft,
  errors,
  onChange,
}: Readonly<{ draft: VenueDraft; errors: DraftErrors; onChange: (key: DraftTextField, value: string) => void }>) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      {FIELDS.map((field) => (
        <div key={field.key} className={field.wide ? "md:col-span-2" : undefined}>
          <FormText
            label={field.label}
            value={draft[field.key]}
            error={errors[field.key]}
            hint={field.hint}
            placeholder={field.placeholder}
            multiline={field.multiline}
            onChange={(value) => onChange(field.key, value)}
          />
        </div>
      ))}
    </div>
  );
}
