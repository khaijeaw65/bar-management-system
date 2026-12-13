"use client";

import type { Reservation, TableSummary } from "@bar/contracts";
import type { BookingActions } from "@/hooks/useBookingActions";
import { moneyOf } from "@/lib/reservations/payment";
import { ArriveChooser } from "./ArriveChooser";
import { CancelDialog } from "./CancelDialog";
import { ConfirmRequestDialog } from "./confirm/ConfirmRequestDialog";
import { WholeBarFlow } from "./confirm/WholeBarFlow";
import { PaymentSheet } from "./payment/PaymentSheet";
import { ResolveDialog } from "./payment/ResolveDialog";
import { BookingDialog } from "./dialog/BookingDialog";

interface BookingActionsHostProps {
  actions: BookingActions;
  now: number;
  tables: TableSummary[];
  rows: Reservation[];
}

/** The one dialog a row action opened: edit, arrive chooser, cancel, a request's confirm (BRIEF-129), the deposit / fee sheet (BRIEF-136). */
export function BookingActionsHost({ actions, now, tables, rows }: Readonly<BookingActionsHostProps>) {
  const { open } = actions;
  if (open === null) return null;
  if (open.kind === "arrive") return <ArriveChooser open={open} actions={actions} />;
  if (open.kind === "cancel") return <CancelDialog row={open.row} actions={actions} />;
  if (open.kind === "edit") return <BookingDialog editing={open.row} now={now} tables={tables} rows={rows} onClose={actions.close} />;
  if (open.kind === "payment") {
    const money = moneyOf(open.row, open.pay);
    return money ? <PaymentSheet row={open.row} kind={open.pay} money={money} onClose={actions.close} /> : null;
  }
  if (open.kind === "resolve") {
    const money = moneyOf(open.row, open.pay);
    return money ? <ResolveDialog row={open.row} kind={open.pay} money={money} onClose={actions.close} /> : null;
  }
  if (open.kind === "confirm") return <ConfirmRequestDialog row={open.row} now={now} tables={tables} rows={rows} onClose={actions.closeAll} />;
  return <WholeBarFlow open={open} actions={actions} now={now} tables={tables} />;
}
