"use client";

import type { ExpenseRow, ExpenseSource, ExpenseWrite } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useState } from "react";
import { formatShortDate } from "@/lib/utils/business-date";
import { formatMonth } from "../../_lib/months";
import { thb } from "../../_lib/money";
import { rowTitle } from "../_lib/sources";
import { useExpensesData } from "./useExpensesData";

export type ExpenseDialogState = { kind: "add" } | { kind: "edit"; row: ExpenseRow } | { kind: "delete"; row: ExpenseRow } | null;

/** The expenses page: the month's data, the chip filter, which dialog is open and the save / delete flows. */
export function useExpensesScreen(month: string | null) {
  const data = useExpensesData(month);
  const [source, setSource] = useState<ExpenseSource | null>(null);
  const [dialog, setDialogState] = useState<ExpenseDialogState>(null);
  const all = data.list.data;
  const shown = all === undefined || source === null ? all : all.filter((row) => row.source === source);

  const setDialog = (next: ExpenseDialogState) => {
    data.save.reset();
    data.remove.reset();
    setDialogState(next);
  };
  const save = (body: ExpenseWrite) => {
    const id = dialog?.kind === "edit" ? dialog.row.sourceRef : null;
    data.save.mutate({ id, body }, {
      onSuccess: (row) => {
        setDialog(null);
        toast.success(`บันทึกแล้ว · ${rowTitle(row)} ${thb(row.amount)}`, {
          description: `หมวด ${row.categoryName} · นับใน P&L ${formatMonth(row.incurredOn.slice(0, 7))} (วันที่ ${formatShortDate(row.incurredOn)})`,
        });
      },
    });
  };
  const remove = (row: ExpenseRow, pin: string) => {
    data.remove.mutate({ id: row.sourceRef, pin }, {
      onSuccess: () => {
        setDialog(null);
        toast.success(`ลบค่าใช้จ่าย ${rowTitle(row)} แล้ว`, { description: `หายจาก P&L ${formatMonth(row.incurredOn.slice(0, 7))} · บันทึกในประวัติการแก้ไข` });
      },
    });
  };

  return { data, all, shown, source, setSource, dialog, setDialog, save, remove };
}
