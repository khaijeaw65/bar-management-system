"use client";

import type { ExpenseCategory, ExpenseRow, ExpenseWrite } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { Check, Package, Trash2 } from "lucide-react";
import { FinanceDialogFrame } from "../../_components/FinanceDialogFrame";
import { FinanceField } from "../../_components/FinanceField";
import { FinanceSelect } from "../../_components/FinanceSelect";
import { InfoLine } from "../../_components/InfoLine";
import { categoryOptions, pickable } from "../../_lib/categories";
import { useExpenseForm } from "../_hooks/useExpenseForm";
import { ExpenseDateField } from "./ExpenseDateField";

interface ExpenseDialogProps {
  row: ExpenseRow | null;
  today: string;
  categories: readonly ExpenseCategory[];
  pending: boolean;
  serverErrors: string[];
  onSave: (body: ExpenseWrite) => void;
  onDelete: (row: ExpenseRow) => void;
  onClose: () => void;
}

// expenses·2–4 (AD, Screen.dc.html:53): add or edit a manual expense; edit also offers ลบ (PS2).
export function ExpenseDialog({ row, today, categories, pending, serverErrors, onSave, onDelete, onClose }: Readonly<ExpenseDialogProps>) {
  const { values, errors, set, submit } = useExpenseForm(row, today);
  const fieldErrors = Object.values(errors);
  const problems = fieldErrors.length > 0 ? fieldErrors : serverErrors;
  const options = categoryOptions(pickable(categories, row?.categoryId ?? null));
  const save = () => {
    const body = submit();
    if (body) onSave(body);
  };
  const actions = (
    <>
      <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
      <Button fullWidth isPending={pending} onPress={save}>
        <Check aria-hidden size={16} />
        {pending ? "กำลังบันทึก…" : "บันทึก"}
      </Button>
    </>
  );

  return (
    <FinanceDialogFrame heading={row ? "แก้ไขค่าใช้จ่าย" : "บันทึกค่าใช้จ่าย"} actions={actions} onClose={onClose}>
      {problems.length > 0 ? (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Title>{`ยังบันทึกไม่ได้ — แก้ ${problems.length} จุด`}</Alert.Title>
            <Alert.Description>{problems.join(" · ")}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      <FinanceSelect label="หมวด" value={values.categoryId} options={options} error={errors.categoryId} placeholder="เลือกหมวด" onChange={(id) => set("categoryId", id)} />
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <FinanceField label="จำนวนเงิน" value={values.amount} error={errors.amount} suffix="บาท" numeric onChange={(text) => set("amount", text)} />
        <ExpenseDateField value={values.incurredOn} error={errors.incurredOn} onChange={(date) => set("incurredOn", date)} />
      </div>
      <FinanceField label="รายการ / หมายเหตุ" value={values.note} placeholder="เช่น ค่าไฟ ต.ค." onChange={(text) => set("note", text)} />
      <InfoLine icon={Package}>ซื้อของเข้าสต็อก → บันทึกที่ รับของ / ซื้อหน้าร้าน (จัดซื้อ) ไม่ใช่ที่นี่ — จะได้ไม่นับซ้ำ</InfoLine>
      {row ? (
        <Button variant="danger-soft" size="sm" className="self-start" isDisabled={pending} onPress={() => onDelete(row)}>
          <Trash2 aria-hidden size={14} />
          ลบ
        </Button>
      ) : null}
    </FinanceDialogFrame>
  );
}
