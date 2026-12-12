"use client";

import { Button, Description, FieldError, InputGroup, Label, TextField } from "@heroui/react";
import type { BlockedIngredient } from "@bar/contracts";
import { Minus, Plus } from "lucide-react";
import { blockerUnitLabel, claimQtyHint } from "@/lib/stock/claim";

interface StockClaimQtyFieldProps {
  blocker: BlockedIngredient | null;
  isMulti: boolean;
  qty: string;
  fieldError: string | null;
  locked: boolean;
  onChange: (value: string) => void;
  onStep: (delta: 1 | -1) => void;
}

export function StockClaimQtyField({
  blocker,
  isMulti,
  qty,
  fieldError,
  locked,
  onChange,
  onStep,
}: Readonly<StockClaimQtyFieldProps>) {
  if (isMulti || !blocker) {
    return (
      <p className="text-small text-text-muted">
        หมดมากกว่า 1 อย่าง — เปิดขายได้โดยไม่ระบุจำนวน (ระบุจำนวนได้เมื่อหมดเพียง 1 อย่าง)
      </p>
    );
  }

  const unit = blockerUnitLabel(blocker);
  const hasStepper = blocker.containerSize !== null;
  const minusOff = locked || qty.trim().length === 0 || qty.trim() === "0";

  return (
    <div className="flex items-end gap-2">
      <TextField
        className="min-w-0 flex-1"
        value={qty}
        isInvalid={fieldError !== null}
        isDisabled={locked}
        onChange={onChange}
      >
        <Label>เหลือประมาณ (ไม่ใส่ก็ได้)</Label>
        <InputGroup>
          <InputGroup.Input inputMode="decimal" placeholder="—" />
          <InputGroup.Suffix className="text-small text-text-muted">{unit}</InputGroup.Suffix>
        </InputGroup>
        {fieldError ? <FieldError>{fieldError}</FieldError> : <Description>{claimQtyHint(qty, blocker)}</Description>}
      </TextField>
      {hasStepper ? (
        <div className="flex gap-2 pb-6">
          <Button isIconOnly variant="secondary" aria-label={`ลด 1 ${unit}`} isDisabled={minusOff} onPress={() => onStep(-1)}>
            <Minus aria-hidden size={16} />
          </Button>
          <Button isIconOnly variant="secondary" aria-label={`เพิ่ม 1 ${unit}`} isDisabled={locked} onPress={() => onStep(1)}>
            <Plus aria-hidden size={16} />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
