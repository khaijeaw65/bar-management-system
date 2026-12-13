"use client";

import type { ExpenseCategory } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useState } from "react";
import type { CategoryAction } from "../_components/CategoryMenu";
import { useCategoriesData } from "./useCategoriesData";

export type CategoryDialogState =
  | { kind: "add" }
  | { kind: "rename"; category: ExpenseCategory }
  | { kind: "delete"; category: ExpenseCategory }
  | null;

/** The categories page: data for the shared month, which dialog is open, and add / rename / toggle / delete. */
export function useCategoriesScreen(month: string | null) {
  const data = useCategoriesData(month);
  const [dialog, setDialogState] = useState<CategoryDialogState>(null);
  const setDialog = (next: CategoryDialogState) => {
    data.create.reset();
    data.update.reset();
    data.remove.reset();
    setDialogState(next);
  };
  const close = () => setDialog(null);

  const toggle = (category: ExpenseCategory) =>
    data.update.mutate({ id: category.id, body: { isActive: !category.isActive } }, {
      onSuccess: () =>
        category.isActive
          ? toast.success(`ปิดใช้งาน ${category.name} แล้ว`, { description: "ซ่อนจากตัวเลือก · รายการเดิมยังอยู่ใน P&L" })
          : toast.success(`เปิดใช้งาน ${category.name} แล้ว`),
      onError: (error) => toast.danger(`${category.isActive ? "ปิดใช้" : "เปิดใช้"} ${category.name} ไม่สำเร็จ`, { description: error.message }),
    });
  const onAction = (action: CategoryAction, category: ExpenseCategory) => {
    if (action === "toggle") toggle(category);
    else setDialog({ kind: action, category });
  };
  const saveName = (name: string) => {
    if (dialog?.kind === "rename") data.update.mutate({ id: dialog.category.id, body: { name } }, { onSuccess: close });
    else data.create.mutate(name, { onSuccess: close });
  };
  const remove = (category: ExpenseCategory, pin: string, affected: { expenses: number; templates: string[] }) =>
    data.remove.mutate({ id: category.id, pin }, {
      onSuccess: () => {
        close();
        const parts = [
          affected.expenses > 0 ? `รายการเดิม ${affected.expenses} รายการแสดงเป็น ${category.name} (ลบแล้ว)` : null,
          affected.templates.length > 0 ? `${affected.templates.join(", ")} สิ้นสุดวันนี้` : null,
        ].filter((part) => part !== null);
        toast.success(`ลบหมวด ${category.name} แล้ว`, { description: parts.length > 0 ? parts.join(" · ") : undefined });
      },
    });

  return { data, dialog, setDialog, close, onAction, saveName, remove };
}
