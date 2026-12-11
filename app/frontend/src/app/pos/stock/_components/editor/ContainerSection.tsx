"use client";

import type { StockListItem } from "@bar/contracts";
import { Description, FieldError, Input, Label, Switch, TextField } from "@heroui/react";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import type { StockDraft, StockErrors } from "../../_lib/draft";
import { AmountField } from "./AmountField";
import { CurrentStock } from "./CurrentStock";
import { EditorSection } from "./EditorSection";
import { OpeningFields } from "./OpeningFields";

export function ContainerSection({
  item,
  draft,
  errors,
  onChange,
}: Readonly<{ item?: StockListItem; draft: StockDraft; errors: StockErrors; onChange: (changes: Partial<StockDraft>) => void }>) {
  return (
    <EditorSection title="ภาชนะ และยอด">
      <Switch isSelected={draft.hasContainer} onChange={(hasContainer) => onChange({ hasContainer })}>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Switch.Content>
          <Label>มาเป็นภาชนะ</Label>
          <Description>ขวด ถัง แพ็ค — ใช้คำนวณของหายตอนเปิดของใหม่</Description>
        </Switch.Content>
      </Switch>
      {draft.hasContainer ? (
        <div className="grid grid-cols-2 gap-3">
          <TextField value={draft.containerName} isInvalid={errors.containerName !== undefined} onChange={(containerName) => onChange({ containerName })}>
            <Label>ชื่อภาชนะ</Label>
            <Input placeholder="ขวด" />
            {errors.containerName ? <FieldError>{errors.containerName}</FieldError> : null}
          </TextField>
          <AmountField
            label="ขนาด"
            value={draft.containerSize}
            suffix={UNIT_WORDS[draft.unit]}
            placeholder="700"
            error={errors.containerSize}
            onChange={(containerSize) => onChange({ containerSize })}
          />
        </div>
      ) : null}
      {item ? <CurrentStock item={item} /> : <OpeningFields draft={draft} errors={errors} onChange={onChange} />}
    </EditorSection>
  );
}
