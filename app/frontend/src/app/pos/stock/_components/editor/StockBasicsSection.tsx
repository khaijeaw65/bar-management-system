"use client";

import { FieldError, Input, Label, TextField } from "@heroui/react";
import type { StockDraft, StockErrors } from "../../_lib/draft";
import { CategoryRadios } from "./CategoryRadios";
import { EditorSection } from "./EditorSection";
import { UnitSelect } from "./UnitSelect";

export function StockBasicsSection({
  draft,
  errors,
  isNew,
  unitLocked,
  onChange,
}: Readonly<{
  draft: StockDraft;
  errors: StockErrors;
  isNew: boolean;
  unitLocked: boolean;
  onChange: (changes: Partial<StockDraft>) => void;
}>) {
  return (
    <EditorSection title="ข้อมูลหลัก">
      <TextField value={draft.name} isInvalid={errors.name !== undefined} onChange={(name) => onChange({ name })}>
        <Label>ชื่อรายการ</Label>
        <Input placeholder="เช่น Jameson, ช้างดราฟต์, หมูยอ" />
        {errors.name ? <FieldError>{errors.name}</FieldError> : null}
      </TextField>
      <CategoryRadios
        value={draft.category}
        // ui.md CD-16: auto-86 defaults on for A, off for B; C never has it. Only a new item takes the default.
        onChange={(category) => onChange(isNew ? { category, auto86: category === "A" } : { category })}
      />
      {draft.category === "C" ? null : (
        <UnitSelect value={draft.unit} locked={unitLocked} onChange={(unit) => onChange({ unit })} />
      )}
    </EditorSection>
  );
}
