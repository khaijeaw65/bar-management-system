"use client";

import type { ExpenseCategory } from "@bar/contracts";
import { Skeleton } from "@heroui/react";
import { CircleCheck, Info } from "lucide-react";
import { LoadError } from "@/components/ui/LoadError";
import { FinancePinDialog } from "../../_components/FinancePinDialog";
import { InfoLine } from "../../_components/InfoLine";
import { useCategoryImpact } from "../_hooks/useCategoryImpact";
import { ImpactExpenses } from "./ImpactExpenses";
import { ImpactTemplates } from "./ImpactTemplates";

interface DeleteCategoryDialogProps {
  category: ExpenseCategory;
  pending: boolean;
  error: string | null;
  onTyping: () => void;
  onConfirm: (pin: string, affected: { expenses: number; templates: string[] }) => void;
  onClose: () => void;
}

// AC 9 (recurring·7–9, J3): what the delete touches first, then the owner's PIN.
export function DeleteCategoryDialog({ category, pending, error, onTyping, onConfirm, onClose }: Readonly<DeleteCategoryDialogProps>) {
  const impact = useCategoryImpact(category.id);
  const rows = impact.expenses.data;
  const templates = impact.templates.data;
  const empty = rows?.length === 0 && templates?.length === 0;
  const info = empty
    ? "หมวดจะหายจากตัวเลือกทุกที่ · ยังไม่มีรายการใดใช้หมวดนี้"
    : `ยังอยู่ใน P&L เดิม แสดงเป็น "${category.name} (ลบแล้ว)" · หมวดจะหายจากตัวเลือกทุกที่`;
  const failed = impact.expenses.isError || impact.templates.isError;
  const retry = () => void Promise.all([impact.expenses.refetch(), impact.templates.refetch()]);

  return (
    <FinancePinDialog
      title={`ลบหมวด ${category.name}?`}
      confirmLabel="ลบหมวด"
      pending={pending || rows === undefined || templates === undefined}
      error={error}
      onTyping={onTyping}
      onConfirm={(pin) => {
        if (rows && templates) onConfirm(pin, { expenses: rows.length, templates: templates.map((entry) => entry.name) });
      }}
      onClose={onClose}
    >
      <InfoLine icon={Info}>{info}</InfoLine>
      {failed ? <LoadError title="โหลดรายการในหมวดไม่สำเร็จ" onRetry={retry} /> : null}
      {!failed && (rows === undefined || templates === undefined) ? <Skeleton className="h-24 rounded-lg" /> : null}
      {rows && rows.length > 0 ? <ImpactExpenses rows={rows} /> : null}
      {templates && templates.length > 0 ? <ImpactTemplates templates={templates} /> : null}
      {empty ? <InfoLine icon={CircleCheck}>ไม่มีค่าใช้จ่ายและค่าใช้จ่ายประจำในหมวดนี้</InfoLine> : null}
    </FinancePinDialog>
  );
}
