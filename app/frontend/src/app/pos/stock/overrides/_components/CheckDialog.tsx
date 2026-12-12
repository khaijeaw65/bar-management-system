"use client";

import type { StockOverrideRow } from "@bar/contracts";
import { AlertDialog, Button, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { useCheckOverride } from "../_hooks/useCheckOverride";
import { overrideView } from "../_lib/override-copy";

// P-5 (board Screen.dc.html:353-361): the alertdialog for ตรวจแล้ว, with an optional note.
export function CheckDialog({ row, onClose }: Readonly<{ row: StockOverrideRow; onClose: () => void }>) {
  const check = useCheckOverride(row, onClose);
  const view = overrideView(row);

  return (
    <AlertDialog.Root isOpen onOpenChange={(open) => { if (!open && !check.pending) onClose(); }}>
      <AlertDialog.Backdrop isDismissable={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Heading>{view.dialogTitle}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-3">
              <p className="tabular-nums text-text-muted">{view.dialogBody}</p>
              <TextField value={check.note} isInvalid={check.noteError !== null} onChange={check.changeNote} className="flex flex-col gap-1.5">
                <Label>บันทึกผลตรวจ (ไม่บังคับ)</Label>
                <TextArea rows={3} className="border border-line bg-surface-input" />
                {check.noteError ? <FieldError>{check.noteError}</FieldError> : null}
              </TextField>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button variant="secondary" isDisabled={check.pending} onPress={onClose}>ยกเลิก</Button>
              <Button variant="primary" isPending={check.pending} onPress={check.submit}>
                {check.pending ? "กำลังบันทึก…" : "ตรวจแล้ว"}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog.Root>
  );
}
