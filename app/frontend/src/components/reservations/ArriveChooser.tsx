"use client";

import { Button, Modal } from "@heroui/react";
import type { BookingActions, OpenAction } from "@/hooks/useBookingActions";

type ArriveOpen = Extract<OpenAction, { kind: "arrive" }>;

// P-6: which table to open for the guest, first preselected; SEAT_IN_USE keeps it open with the message.
export function ArriveChooser({ open, actions }: Readonly<{ open: ArriveOpen; actions: BookingActions }>) {
  const { row, seats, seatId, error } = open;
  const seat = seats.find((entry) => entry.id === seatId);
  const title = `เปิดโต๊ะไหน · ${row.guestName} ${row.headcount} คน`;

  return (
    <Modal.Backdrop isOpen onOpenChange={(next) => { if (!next) actions.close(); }}>
      <Modal.Container size="sm" scroll="inside">
        <Modal.Dialog className="flex max-w-120 flex-col gap-3">
          <Modal.Heading className="text-heading">{title}</Modal.Heading>
          <Modal.Body className="flex flex-col gap-3 p-1">
            {/* Native radios inside their labels (ChoiceRadios precedent): the input itself takes the click. */}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-label text-text-muted">โต๊ะที่จะเปิด</legend>
              {seats.map((entry) => (
                <label key={entry.id} className="flex min-h-11 cursor-pointer items-center gap-2.5">
                  <input
                    type="radio"
                    name="arrive-seat"
                    value={entry.id}
                    checked={entry.id === seatId}
                    onChange={() => actions.chooseSeat(entry.id)}
                    className="size-4 accent-accent"
                  />
                  <span className="text-body">{entry.label}</span>
                </label>
              ))}
            </fieldset>
            {error ? <p role="alert" className="text-small text-text-danger">{error}</p> : null}
          </Modal.Body>
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-11 flex-1" onPress={actions.close}>ยกเลิก</Button>
            <Button
              className="min-h-11 flex-1"
              isDisabled={!seat || actions.busy}
              onPress={() => {
                if (seat) actions.confirmArrive(row, seat, seats);
              }}
            >
              เปิดโต๊ะ
            </Button>
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
