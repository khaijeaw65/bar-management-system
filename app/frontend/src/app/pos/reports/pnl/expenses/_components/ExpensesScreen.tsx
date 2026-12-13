"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { PnlHead } from "../../_components/PnlHead";
import { useFinanceMonth } from "../../_hooks/useFinanceMonth";
import { formatMonth } from "../../_lib/months";
import { useExpensesScreen } from "../_hooks/useExpensesScreen";
import { SOURCE_LABELS } from "../_lib/sources";
import { ExpenseBody } from "./ExpenseBody";
import { ExpenseDialogs } from "./ExpenseDialogs";
import { MonthSelect } from "./MonthSelect";
import { SourceChips } from "./SourceChips";

// AC 1–6, 11 — ค่าใช้จ่าย (CD-22 expenses·1–10, phone · 390).
export function ExpensesScreen() {
  const { today, current, month, setMonth } = useFinanceMonth();
  const screen = useExpensesScreen(month);
  const add = () => screen.setDialog({ kind: "add" });
  const action = (
    <Button isDisabled={today === null} onPress={add}>
      <Plus aria-hidden size={16} />
      บันทึกค่าใช้จ่าย
    </Button>
  );

  return (
    <>
      <PnlHead title={month ? `ค่าใช้จ่าย · ${formatMonth(month)}` : "ค่าใช้จ่าย"} action={action} />
      {month && current ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SourceChips rows={screen.all ?? []} source={screen.source} onChoose={screen.setSource} />
          <MonthSelect month={month} current={current} onChange={setMonth} />
        </div>
      ) : null}
      {month ? (
        <ExpenseBody
          month={month}
          rows={screen.shown}
          monthEmpty={screen.all?.length === 0}
          filterLabel={screen.source ? SOURCE_LABELS[screen.source] : null}
          failed={screen.data.list.isError}
          onRetry={() => void screen.data.list.refetch()}
          onAdd={add}
          onEdit={(row) => screen.setDialog({ kind: "edit", row })}
          onDelete={(row) => screen.setDialog({ kind: "delete", row })}
        />
      ) : null}
      {today ? <ExpenseDialogs screen={screen} today={today} /> : null}
    </>
  );
}
