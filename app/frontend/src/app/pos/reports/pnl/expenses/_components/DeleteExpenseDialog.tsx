"use client";

import type { ExpenseRow } from "@bar/contracts";
import { Info } from "lucide-react";
import { FinancePinDialog } from "../../_components/FinancePinDialog";
import { InfoLine } from "../../_components/InfoLine";
import { formatMonth } from "../../_lib/months";
import { thb } from "../../_lib/money";
import { rowTitle } from "../_lib/sources";

interface DeleteExpenseDialogProps {
  row: ExpenseRow;
  pending: boolean;
  error: string | null;
  onTyping: () => void;
  onConfirm: (pin: string) => void;
  onClose: () => void;
}

// expenses·6–7 (DL, Screen.dc.html:224): a manual expense is soft-deleted with the owner's PIN (PS2).
export function DeleteExpenseDialog({ row, pending, error, onTyping, onConfirm, onClose }: Readonly<DeleteExpenseDialogProps>) {
  return (
    <FinancePinDialog
      title={`ลบค่าใช้จ่าย · ${rowTitle(row)} ${thb(row.amount)}?`}
      confirmLabel="ลบค่าใช้จ่าย"
      pending={pending}
      error={error}
      onTyping={onTyping}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <InfoLine icon={Info}>{`ลบได้เฉพาะรายการที่บันทึกเอง · หายจาก P&L ${formatMonth(row.incurredOn.slice(0, 7))} · เก็บไว้ในประวัติการแก้ไข`}</InfoLine>
    </FinancePinDialog>
  );
}
