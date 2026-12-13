"use client";

import type { CreateRecurringExpense, ExpenseCategory } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { FinanceDialogFrame } from "../../_components/FinanceDialogFrame";
import { FinanceField } from "../../_components/FinanceField";
import { FinanceSelect } from "../../_components/FinanceSelect";
import { categoryOptions, pickable } from "../../_lib/categories";
import { firstMonthOptions } from "../../_lib/months";
import { useRecurringForm } from "../_hooks/useRecurringForm";

interface AddRecurringDialogProps {
  current: string;
  categories: readonly ExpenseCategory[];
  pending: boolean;
  serverErrors: string[];
  onSave: (body: CreateRecurringExpense) => void;
  onClose: () => void;
}

// AC 7: a new monthly cost counts from the 1st of its first month (PS3) — this month or the next 2 (P-5).
export function AddRecurringDialog({ current, categories, pending, serverErrors, onSave, onClose }: Readonly<AddRecurringDialogProps>) {
  const { values, errors, set, submit } = useRecurringForm(current);
  const save = () => {
    const body = submit();
    if (body) onSave(body);
  };
  const actions = (
    <>
      <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
      <Button fullWidth isPending={pending} onPress={save}><Plus aria-hidden size={16} />เพิ่ม</Button>
    </>
  );
  return (
    <FinanceDialogFrame heading="เพิ่มค่าใช้จ่ายประจำ" actions={actions} onClose={onClose}>
      {serverErrors.length > 0 ? (
        <Alert status="danger" role="alert"><Alert.Content><Alert.Title>{serverErrors.join(" · ")}</Alert.Title></Alert.Content></Alert>
      ) : null}
      <FinanceField label="ชื่อรายการ" value={values.name} error={errors.name} placeholder="เช่น ค่าเช่า" onChange={(text) => set("name", text)} />
      <FinanceSelect label="หมวด" value={values.categoryId} options={categoryOptions(pickable(categories))} error={errors.categoryId} placeholder="เลือกหมวด" onChange={(id) => set("categoryId", id)} />
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <FinanceField label="จำนวน / เดือน" value={values.amount} error={errors.amount} suffix="บาท" numeric onChange={(text) => set("amount", text)} />
        <FinanceSelect label="เริ่มเดือน" value={values.firstMonth} options={firstMonthOptions(current)} onChange={(month) => set("firstMonth", month)} />
      </div>
    </FinanceDialogFrame>
  );
}
