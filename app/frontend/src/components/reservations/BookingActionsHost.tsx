"use client";

import type { Reservation, TableSummary } from "@bar/contracts";
import type { BookingActions } from "@/hooks/useBookingActions";
import { ArriveChooser } from "./ArriveChooser";
import { CancelDialog } from "./CancelDialog";
import { ConfirmRequestDialog } from "./confirm/ConfirmRequestDialog";
import { BookingDialog } from "./dialog/BookingDialog";

interface BookingActionsHostProps {
  actions: BookingActions;
  now: number;
  tables: TableSummary[];
  rows: Reservation[];
}

/** The one dialog a row action opened: edit, arrive chooser, cancel, or a request's confirm (BRIEF-129). */
export function BookingActionsHost({ actions, now, tables, rows }: Readonly<BookingActionsHostProps>) {
  const { open } = actions;
  if (open === null) return null;
  if (open.kind === "arrive") return <ArriveChooser open={open} actions={actions} />;
  if (open.kind === "cancel") return <CancelDialog row={open.row} actions={actions} />;
  if (open.kind === "edit") return <BookingDialog editing={open.row} now={now} tables={tables} rows={rows} onClose={actions.close} />;
  if (open.kind === "confirm") return <ConfirmRequestDialog row={open.row} now={now} tables={tables} rows={rows} onClose={actions.closeAll} />;
  return null;
}
