"use client";

import type { ReceiptActions } from "../_hooks/useReceiptActions";
import { CancelBlockedDialog } from "./CancelBlockedDialog";
import { CancelReceiptDialog } from "./CancelReceiptDialog";
import { MarkPaidDialog } from "./MarkPaidDialog";

/** The one receipts dialog open at a time: mark paid, cancel confirm, or cancel blocked. */
export function ReceiptDialogs({ actions, today }: Readonly<{ actions: ReceiptActions; today: string }>) {
  if (actions.paying) {
    const receipt = actions.paying;
    return <MarkPaidDialog receipt={receipt} today={today} pending={actions.pending} onSave={(body) => actions.markPaid(receipt, body)} onClose={actions.close} />;
  }
  if (actions.cancelling) {
    const receipt = actions.cancelling;
    return <CancelReceiptDialog receipt={receipt} pending={actions.pending} onConfirm={() => actions.confirmCancel(receipt)} onClose={actions.close} />;
  }
  if (actions.blocked) return <CancelBlockedDialog label={actions.blocked.label} message={actions.blocked.message} onClose={actions.close} />;
  return null;
}
