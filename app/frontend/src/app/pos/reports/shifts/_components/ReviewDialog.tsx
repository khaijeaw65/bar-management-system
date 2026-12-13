"use client";

import { ReviewShiftBodySchema, type ReviewShiftBody, type ShiftDetail } from "@bar/contracts";
import { Button, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { CheckCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { InfoLine } from "@/app/pos/shift/_components/InfoLine";
import { ShiftDialogFrame } from "@/app/pos/shift/_components/ShiftDialogFrame";
import { formatShortDate } from "@/lib/utils/business-date";
import { reviewWarning } from "../_lib/summary";

interface ReviewDialogProps {
  detail: ShiftDetail;
  isPending: boolean;
  onReview: (body: ReviewShiftBody) => void;
  onClose: () => void;
}

/** A blank note sends no key; anything else goes through the contract (trimmed, 1–500). */
function parseNote(note: string): { body: ReviewShiftBody } | { error: string } {
  if (note.trim() === "") return { body: {} };
  const parsed = ReviewShiftBodySchema.safeParse({ note });
  if (parsed.success) return { body: parsed.data };
  return { error: parsed.error.issues.map((issue) => issue.message).join(", ") };
}

// ·2 (a sheet at 390): every unchecked transfer listed together; the owner's note is optional (AC 10).
export function ReviewDialog({ detail, isPending, onReview, onClose }: Readonly<ReviewDialogProps>) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const warning = reviewWarning(detail);
  const changeNote = (next: string) => {
    setNote(next);
    setError(null);
  };
  const submit = () => {
    const parsed = parseNote(note);
    if ("error" in parsed) setError(parsed.error);
    else onReview(parsed.body);
  };
  const actions = (
    <>
      <Button variant="secondary" className="min-h-11 w-full" isDisabled={isPending} onPress={onClose}>
        ยกเลิก
      </Button>
      <Button className="min-h-11 w-full" isPending={isPending} isDisabled={isPending} onPress={submit}>
        <CheckCheck aria-hidden size={16} />
        ตรวจทาน
      </Button>
    </>
  );
  return (
    <ShiftDialogFrame label="ตรวจทานกะ" heading={`ตรวจทานกะ ${formatShortDate(detail.shift.businessDate)}?`} actions={actions} onClose={onClose}>
      {warning ? <InfoLine icon={TriangleAlert} text={warning} tone="warning" /> : null}
      <TextField variant="secondary" value={note} isInvalid={error !== null} onChange={changeNote}>
        <Label>บันทึกของเจ้าของ (ไม่บังคับ)</Label>
        <TextArea rows={2} placeholder="เช่น ถามแนนแล้ว สลิปจริง" />
        {error ? <FieldError>{error}</FieldError> : null}
      </TextField>
    </ShiftDialogFrame>
  );
}
