"use client";

import type { Reservation, TableSummary } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Check } from "lucide-react";
import type { BookingActions, OpenAction } from "@/hooks/useBookingActions";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { useWholeBarConfirm, type WholeBarConfirmState } from "@/hooks/useWholeBarConfirm";
import { wholeBarButton, wholeBarTitle } from "@/lib/reservations/confirm";
import { CancelDialog } from "../CancelDialog";
import { BookingDialog } from "../dialog/BookingDialog";
import { RequestShell } from "./RequestShell";
import { WholeBarFields } from "./WholeBarFields";

interface WholeBarFlowProps {
  open: Extract<OpenAction, { kind: "wholeBar" }>;
  actions: BookingActions;
  now: number;
  tables: TableSummary[];
}

// P-6: the whole-bar dialog, or the W4 cancel / edit dialog opened from its list in its place (one dialog on screen).
// Mounted for as long as the whole bar is open, so its form survives the round trip.
export function WholeBarFlow({ open, actions, now, tables }: Readonly<WholeBarFlowProps>) {
  const form = useWholeBarConfirm(open.row, actions.closeAll);
  const { inner } = open;
  const nightRows = form.night.rows;
  if (inner?.kind === "cancel") {
    return <CancelDialog row={inner.row} actions={actions} onDone={() => form.record(`ยกเลิก ${inner.row.guestName}`)} />;
  }
  if (inner?.kind === "edit" && nightRows) {
    return (
      <BookingDialog
        editing={inner.row}
        now={now}
        tables={tables}
        rows={nightRows}
        onClose={actions.close}
        onDone={() => form.record(`ย้าย ${inner.row.guestName}`)}
      />
    );
  }
  return (
    <RequestShell title={wholeBarTitle(open.row)} onClose={actions.closeAll} footer={<WholeBarFooter form={form} />}>
      <WholeBarFields
        row={open.row}
        form={form}
        onCancel={(row: Reservation) => actions.openInner({ kind: "cancel", row })}
        onMove={(row: Reservation) => actions.openInner({ kind: "edit", row })}
      />
    </RequestShell>
  );
}

function WholeBarFooter({ form }: Readonly<{ form: WholeBarConfirmState }>) {
  const phone = useMedia(PHONE_QUERY);
  return (
    <div className="flex w-full gap-2">
      <Button variant="secondary" className="min-h-11 flex-1" isDisabled={!form.canDecline} onPress={form.decline}>ปฏิเสธ</Button>
      <Button className="min-h-11 flex-1" isDisabled={!form.canConfirm} onPress={form.submit}>
        <Check aria-hidden size={16} />
        {wholeBarButton(form.items.length, phone)}
      </Button>
    </div>
  );
}
