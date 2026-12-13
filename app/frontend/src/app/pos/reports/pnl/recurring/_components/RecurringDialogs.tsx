"use client";

import { serverMessages } from "../../_lib/errors";
import type { useRecurringScreen } from "../_hooks/useRecurringScreen";
import { AddRecurringDialog } from "./AddRecurringDialog";
import { ChangeAmountDialog } from "./ChangeAmountDialog";
import { EndRecurringDialog } from "./EndRecurringDialog";

interface RecurringDialogsProps {
  screen: ReturnType<typeof useRecurringScreen>;
  current: string;
}

/** Whichever recurring dialog is open: add, change amount (J2) or end (recurring·2). */
export function RecurringDialogs({ screen, current }: Readonly<RecurringDialogsProps>) {
  const { dialog, setDialog, data } = screen;
  const close = () => setDialog(null);
  if (dialog === null) return null;
  if (dialog.kind === "end") {
    return <EndRecurringDialog row={dialog.row} current={current} pending={data.end.isPending} onConfirm={() => screen.end(dialog.row)} onClose={close} />;
  }
  if (dialog.kind === "change") {
    const row = dialog.row;
    return (
      <ChangeAmountDialog
        row={row}
        current={current}
        pending={data.change.isPending}
        serverErrors={data.change.error ? serverMessages(data.change.error) : []}
        onSave={(amount, firstMonth) => screen.change(row, amount, firstMonth)}
        onClose={close}
      />
    );
  }
  return (
    <AddRecurringDialog
      current={current}
      categories={data.categories.data ?? []}
      pending={data.add.isPending}
      serverErrors={data.add.error ? serverMessages(data.add.error) : []}
      onSave={screen.add}
      onClose={close}
    />
  );
}
