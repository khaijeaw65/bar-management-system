"use client";

import type { CreateRecurringExpense } from "@bar/contracts";
import { useState } from "react";
import { parseAmount } from "../../_lib/money";

export interface RecurringFormValues {
  name: string;
  categoryId: string | null;
  amount: string;
  firstMonth: string;
}

export type RecurringFormErrors = Partial<Record<"name" | "categoryId" | "amount", string>>;

export function validateRecurring(values: RecurringFormValues): { errors: RecurringFormErrors; body: CreateRecurringExpense | null } {
  const name = values.name.trim();
  const amount = parseAmount(values.amount);
  const errors: RecurringFormErrors = {};
  if (name === "") errors.name = "กรอกชื่อรายการ";
  if (values.categoryId === null) errors.categoryId = "เลือกหมวด";
  if (amount === null) errors.amount = "ต้องมากกว่า 0";
  if (name === "" || values.categoryId === null || amount === null) return { errors, body: null };
  return { errors, body: { name, categoryId: values.categoryId, amount, firstMonth: values.firstMonth } };
}

/** Add-recurring values (first month defaults to this month, P-5) and the errors of the last press. */
export function useRecurringForm(current: string) {
  const [values, setValues] = useState<RecurringFormValues>({ name: "", categoryId: null, amount: "", firstMonth: current });
  const [errors, setErrors] = useState<RecurringFormErrors>({});
  const set = <K extends keyof RecurringFormValues>(key: K, value: RecurringFormValues[K]) => setValues((prev) => ({ ...prev, [key]: value }));
  const submit = () => {
    const result = validateRecurring(values);
    setErrors(result.errors);
    return result.body;
  };
  return { values, errors, set, submit };
}
