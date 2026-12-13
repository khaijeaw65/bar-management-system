"use client";

import { pinErrorText, serverMessages } from "../../_lib/errors";
import type { useExpensesScreen } from "../_hooks/useExpensesScreen";
import { DeleteExpenseDialog } from "./DeleteExpenseDialog";
import { ExpenseDialog } from "./ExpenseDialog";

interface ExpenseDialogsProps {
  screen: ReturnType<typeof useExpensesScreen>;
  today: string;
}

/** Whichever expense dialog is open: add / edit (expenses·2–5) or delete with PIN (·6–8). */
export function ExpenseDialogs({ screen, today }: Readonly<ExpenseDialogsProps>) {
  const { dialog, setDialog, data } = screen;
  const close = () => setDialog(null);
  if (dialog === null) return null;
  if (dialog.kind === "delete") {
    return (
      <DeleteExpenseDialog
        row={dialog.row}
        pending={data.remove.isPending}
        error={pinErrorText(data.remove.error)}
        onTyping={() => data.remove.reset()}
        onConfirm={(pin) => screen.remove(dialog.row, pin)}
        onClose={close}
      />
    );
  }
  return (
    <ExpenseDialog
      key={dialog.kind === "edit" ? dialog.row.sourceRef : "add"}
      row={dialog.kind === "edit" ? dialog.row : null}
      today={today}
      categories={data.categories.data ?? []}
      pending={data.save.isPending}
      serverErrors={data.save.error ? serverMessages(data.save.error) : []}
      onSave={screen.save}
      onDelete={(row) => setDialog({ kind: "delete", row })}
      onClose={close}
    />
  );
}
