"use client";

import type { Reservation } from "@bar/contracts";
import { Button, Modal } from "@heroui/react";
import type { BookingActions } from "@/hooks/useBookingActions";
import { formatTHB } from "@/lib/utils/format";

interface CancelDialogProps {
  row: Reservation;
  actions: BookingActions;
  /** BRIEF-129 P-6: called when the cancel succeeds (the whole-bar dialog records it). */
  onDone?: () => void;
}

// bk ·23 (staff variant for everyone in W4, P-5): no kind choice; a paid deposit gets the PS1 note.
export function CancelDialog({ row, actions, onDone }: Readonly<CancelDialogProps>) {
  const paid = row.depositStatus === "paid" && row.depositAmount !== null ? row.depositAmount : null;

  return (
    <Modal.Backdrop isOpen onOpenChange={(next) => { if (!next) actions.close(); }}>
      <Modal.Container size="sm">
        <Modal.Dialog className="flex max-w-120 flex-col gap-3">
          <Modal.Heading className="text-heading">{`ยกเลิกการจอง · ${row.guestName} ${row.headcount} คน`}</Modal.Heading>
          {paid ? (
            <Modal.Body className="p-1">
              <p className="rounded-card bg-warning-bg p-3 text-small text-warning-fg">{`มัดจำ ${formatTHB(paid)} จ่ายแล้ว — เจ้าของคืนหรือริบได้ภายหลัง`}</p>
            </Modal.Body>
          ) : null}
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-11 flex-1" onPress={actions.close}>ไม่ยกเลิก</Button>
            <Button variant="danger" className="min-h-11 flex-1" isDisabled={actions.busy} onPress={() => actions.confirmCancel(row, onDone)}>
              ยกเลิกการจอง
            </Button>
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
