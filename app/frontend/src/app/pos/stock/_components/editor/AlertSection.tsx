"use client";

import { Description, Label, Switch } from "@heroui/react";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import type { StockDraft, StockErrors } from "../../_lib/draft";
import { AmountField } from "./AmountField";
import { EditorSection } from "./EditorSection";

export function AlertSection({
  draft,
  errors,
  onChange,
}: Readonly<{ draft: StockDraft; errors: StockErrors; onChange: (changes: Partial<StockDraft>) => void }>) {
  return (
    <EditorSection title="แจ้งเตือน / ปิดขาย">
      <AmountField
        label="เตือนเมื่อเหลือ"
        value={draft.threshold}
        suffix={draft.hasContainer ? draft.containerName.trim() || "ภาชนะ" : UNIT_WORDS[draft.unit]}
        error={errors.lowStockThreshold}
        onChange={(threshold) => onChange({ threshold })}
      />
      <Switch isSelected={draft.auto86} onChange={(auto86) => onChange({ auto86 })}>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Switch.Content>
          <Label>ปิดขายอัตโนมัติเมื่อหมด</Label>
          <Description>เหลือ 0 → เมนูที่ใช้ของนี้สั่งใหม่ไม่ได้ · ออเดอร์ที่ส่งแล้วไม่ถูกยกเลิก · พนักงานกด ยังมีของ ได้</Description>
        </Switch.Content>
      </Switch>
    </EditorSection>
  );
}
