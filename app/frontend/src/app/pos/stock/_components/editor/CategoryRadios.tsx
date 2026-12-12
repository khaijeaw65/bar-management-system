"use client";

import { InvCategorySchema, type InvCategory } from "@bar/contracts";
import { Description, Label, Radio, RadioGroup } from "@heroui/react";

const CATEGORIES: Array<{ value: InvCategory; label: string; hint: string }> = [
  { value: "A", label: "A · นับแม่น", hint: "ของแพง หายแล้วเสียเงิน — เหล้า ไวน์ เบียร์สด" },
  { value: "B", label: "B · นับคร่าว ๆ", hint: "ของถูก ใช้เยอะ — น้ำเชื่อม น้ำผลไม้" },
  { value: "C", label: "C · ไม่นับ", hint: "น้ำแข็ง มะนาว ของตกแต่ง — ไม่มีคงเหลือ" },
];

export function CategoryRadios({ value, onChange }: Readonly<{ value: InvCategory; onChange: (category: InvCategory) => void }>) {
  return (
    <RadioGroup aria-label="หมวด — นับละเอียดแค่ไหน" value={value} onChange={(next) => onChange(InvCategorySchema.parse(next))}>
      <Label>หมวด — นับละเอียดแค่ไหน</Label>
      {CATEGORIES.map((category) => (
        <Radio key={category.value} value={category.value}>
          <Radio.Content>
            <Radio.Control>
              <Radio.Indicator />
            </Radio.Control>
            <Label>{category.label}</Label>
            <Description>{category.hint}</Description>
          </Radio.Content>
        </Radio>
      ))}
    </RadioGroup>
  );
}
