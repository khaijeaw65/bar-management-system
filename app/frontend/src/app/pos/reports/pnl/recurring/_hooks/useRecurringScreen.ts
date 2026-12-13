"use client";

import type { CreateRecurringExpense, RecurringExpense } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useState } from "react";
import { formatMonth } from "../../_lib/months";
import { thb } from "../../_lib/money";
import { inFilter, type RecurringFilter } from "../_lib/status";
import { useRecurringData } from "./useRecurringData";

export type RecurringDialogState = { kind: "add" } | { kind: "change"; row: RecurringExpense } | { kind: "end"; row: RecurringExpense } | null;

/** The recurring page: templates, the status filter, which dialog is open and the three flows. */
export function useRecurringScreen(current: string | null) {
  const data = useRecurringData();
  const [filter, setFilter] = useState<RecurringFilter>("open");
  const [dialog, setDialogState] = useState<RecurringDialogState>(null);
  const shown = data.list.data?.filter((row) => inFilter(row, filter));

  const setDialog = (next: RecurringDialogState) => {
    data.add.reset();
    data.change.reset();
    data.end.reset();
    setDialogState(next);
  };
  const add = (body: CreateRecurringExpense) => data.add.mutate(body, { onSuccess: () => setDialog(null) });
  const end = (row: RecurringExpense) =>
    data.end.mutate(row.id, {
      onSuccess: () => {
        setDialog(null);
        toast.success(`สิ้นสุด ${row.name} แล้ว`, { description: current ? `นับถึง ${formatMonth(current)}` : undefined });
      },
    });
  const change = (row: RecurringExpense, amount: string, firstMonth: string) =>
    data.change.mutate({ row, amount, firstMonth }, {
      onSuccess: () => {
        setDialog(null);
        const was = current ? ` · อันเดิมสิ้นสุด ${formatMonth(current)}` : "";
        toast.success(`เปลี่ยน${row.name}แล้ว`, { description: `${thb(amount)} เริ่ม ${formatMonth(firstMonth)}${was}` });
      },
    });

  return { data, shown, filter, setFilter, dialog, setDialog, add, end, change };
}
