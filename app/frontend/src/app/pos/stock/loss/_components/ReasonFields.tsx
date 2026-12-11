import type { LossReason } from "@bar/contracts";
import { FieldError, Label, TextArea, TextField } from "@heroui/react";
import { REASON_RADIOS } from "../_lib/reasons";
import { ChoiceRadios } from "./ChoiceRadios";

interface ReasonFieldsProps {
  reason: LossReason;
  note: string;
  noteError: string | null;
  onReason: (reason: LossReason) => void;
  onNote: (note: string) => void;
}

// P-7 / P-8 share one reason list; อื่น ๆ makes the note required (L-002).
export function ReasonFields({ reason, note, noteError, onReason, onNote }: Readonly<ReasonFieldsProps>) {
  return (
    <>
      <ChoiceRadios legend="เหตุผล" name="reason" value={reason} options={REASON_RADIOS} onChange={onReason} />
      <TextField value={note} isInvalid={noteError !== null} onChange={onNote} className="flex flex-col gap-1.5">
        <Label>{reason === "other" ? "หมายเหตุ (บังคับ)" : "หมายเหตุ (ไม่บังคับ)"}</Label>
        <TextArea rows={2} placeholder="เช่น ขวดหล่นตอนเปิด" className="border border-line bg-surface-input" />
        {noteError ? <FieldError>{noteError}</FieldError> : null}
      </TextField>
    </>
  );
}
