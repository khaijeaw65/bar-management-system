"use client";

import type { Reservation } from "@bar/contracts";
import { Button, Modal } from "@heroui/react";
import type { BookingActions } from "@/hooks/useBookingActions";
import { dayTitle } from "@/lib/reservations/day";
import { businessToday } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";

interface CancelDialogProps {
  row: Reservation;
  actions: BookingActions;
  /** BRIEF-129 P-6: called when the cancel succeeds (the whole-bar dialog records it). */
  onDone?: () => void;
}

interface CancelCopy {
  title: string;
  action: string;
  info: string | null;
  paid: string | null;
}

/** bk ·23 seat cancel (BRIEF-116 P-5, PS1 note) · BRIEF-136 P-11 whole-bar cancel (its private event goes too). */
function copyOf(row: Reservation): CancelCopy {
  if (row.scope === "seats") {
    const paid = row.depositStatus === "paid" && row.depositAmount !== null ? `มัดจำ ${formatTHB(row.depositAmount)} จ่ายแล้ว — เจ้าของคืนหรือริบได้ภายหลัง` : null;
    return { title: `ยกเลิกการจอง · ${row.guestName} ${row.headcount} คน`, action: "ยกเลิกการจอง", info: null, paid };
  }
  // The Bangkok calendar day of the start ("00:00" cut-off), e.g. "อา. 27 ธ.ค.".
  const day = dayTitle(businessToday(new Date(row.startsAt), "00:00"));
  const parts = [
    row.depositStatus === "paid" && row.depositAmount !== null ? `มัดจำ ${formatTHB(row.depositAmount)}` : null,
    row.feeStatus === "paid" && row.feeAmount !== null ? `ค่าเหมาร้าน ${formatTHB(row.feeAmount)}` : null,
  ].filter((part) => part !== null);
  return {
    title: `ยกเลิกเหมาร้าน · ${day} ${row.guestName} ${row.headcount} คน`,
    action: "ยกเลิกเหมาร้าน",
    info: "งานส่วนตัวในปฏิทินจะถูกยกเลิกด้วย",
    paid: parts.length === 0 ? null : `${parts.join(" · ")} จ่ายแล้ว — คืนหรือริบได้ที่ รอคืน / ริบ`,
  };
}

// bk ·23 (staff variant for everyone in W4, P-5): no kind choice; paid money gets its note.
export function CancelDialog({ row, actions, onDone }: Readonly<CancelDialogProps>) {
  const copy = copyOf(row);
  return (
    <Modal.Backdrop isOpen onOpenChange={(next) => { if (!next) actions.close(); }}>
      <Modal.Container size="sm">
        <Modal.Dialog className="flex max-w-120 flex-col gap-3">
          <Modal.Heading className="text-heading">{copy.title}</Modal.Heading>
          {copy.info || copy.paid ? (
            <Modal.Body className="flex flex-col gap-2 p-1">
              {copy.info ? <p className="rounded-card bg-info-bg p-3 text-small text-info-fg">{copy.info}</p> : null}
              {copy.paid ? <p className="rounded-card bg-warning-bg p-3 text-small text-warning-fg">{copy.paid}</p> : null}
            </Modal.Body>
          ) : null}
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-11 flex-1" onPress={actions.close}>ไม่ยกเลิก</Button>
            <Button variant="danger" className="min-h-11 flex-1" isDisabled={actions.busy} onPress={() => actions.confirmCancel(row, onDone)}>
              {copy.action}
            </Button>
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
