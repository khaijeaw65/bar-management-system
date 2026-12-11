"use client";

import { FieldError, Input, Label, TextField } from "@heroui/react";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import type { StockDraft, StockErrors } from "../../_lib/draft";
import { AmountField } from "./AmountField";
import { EditorSection } from "./EditorSection";

export function PurchaseSection({
  draft,
  errors,
  onChange,
}: Readonly<{ draft: StockDraft; errors: StockErrors; onChange: (changes: Partial<StockDraft>) => void }>) {
  return (
    <EditorSection title="การซื้อ" note="ใช้ตอนสั่งของ">
      <div className="grid grid-cols-2 gap-3">
        <TextField value={draft.purchaseUnit} isInvalid={errors.purchaseUnit !== undefined} onChange={(purchaseUnit) => onChange({ purchaseUnit })}>
          <Label>หน่วยที่ซื้อ</Label>
          <Input placeholder="ลัง" />
          {errors.purchaseUnit ? <FieldError>{errors.purchaseUnit}</FieldError> : null}
        </TextField>
        <AmountField
          label="1 หน่วยซื้อ ="
          value={draft.perPurchase}
          suffix={draft.hasContainer ? draft.containerName.trim() || "ภาชนะ" : UNIT_WORDS[draft.unit]}
          placeholder="12"
          error={errors.unitsPerPurchase}
          onChange={(perPurchase) => onChange({ perPurchase })}
        />
      </div>
    </EditorSection>
  );
}
