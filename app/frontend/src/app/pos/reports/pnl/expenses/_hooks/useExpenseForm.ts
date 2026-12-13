"use client";

import type { ExpenseCategory, ExpenseRow, ExpenseWrite } from "@bar/contracts";
import { useState } from "react";
import { parseAmount } from "../../_lib/money";

export interface ExpenseFormValues {
  categoryId: string | null;
  amount: string;
  incurredOn: string | null;
  note: string;
}

export interface ExpenseFormErrors {
  categoryId?: string;
  amount?: string;
  incurredOn?: string;
}

/** Add: date today, the rest empty (expenses·2). Edit: the row's values (AC 4). */
export function initialValues(row: ExpenseRow | null, today: string): ExpenseFormValues {
  if (row === null) return { categoryId: null, amount: "", incurredOn: today, note: "" };
  return { categoryId: row.categoryId, amount: row.amount, incurredOn: row.incurredOn, note: row.label ?? "" };
}

/** The categories the picker offers: active, not the system one (AC 2) — plus the edited row's own, so it still shows. */
export function pickable(categories: readonly ExpenseCategory[], keep: string | null): ExpenseCategory[] {
  return categories.filter((entry) => (entry.isActive && !entry.isSystem) || entry.id === keep);
}

export function validate(values: ExpenseFormValues): { errors: ExpenseFormErrors; body: ExpenseWrite | null } {
  const amount = parseAmount(values.amount);
  const errors: ExpenseFormErrors = {};
  if (amount === null) errors.amount = "ต้องมากกว่า 0";
  if (values.categoryId === null) errors.categoryId = "เลือกหมวด";
  if (values.incurredOn === null) errors.incurredOn = "เลือกวันที่";
  if (amount === null || values.categoryId === null || values.incurredOn === null) return { errors, body: null };
  const note = values.note.trim();
  return { errors, body: { categoryId: values.categoryId, amount, incurredOn: values.incurredOn, note: note === "" ? null : note } };
}

/** The dialog's values and the errors of the last save press (shown until the next press). */
export function useExpenseForm(row: ExpenseRow | null, today: string) {
  const [values, setValues] = useState<ExpenseFormValues>(() => initialValues(row, today));
  const [errors, setErrors] = useState<ExpenseFormErrors>({});
  const set = <K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) => setValues((prev) => ({ ...prev, [key]: value }));
  const submit = (): ExpenseWrite | null => {
    const result = validate(values);
    setErrors(result.errors);
    return result.body;
  };
  return { values, errors, set, submit };
}
