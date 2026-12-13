"use client";

import type { RecurringExpense } from "@bar/contracts";
import { Button } from "@heroui/react";
import { CircleStop } from "lucide-react";
import { FinanceDialogFrame } from "../../_components/FinanceDialogFrame";
import { formatMonth } from "../../_lib/months";

interface EndRecurringDialogProps {
  row: RecurringExpense;
  current: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

// recurring·2 · P-5: the end month is this business month (the end route takes no body) — shown as text.
export function EndRecurringDialog({ row, current, pending, onConfirm, onClose }: Readonly<EndRecurringDialogProps>) {
  const actions = (
    <>
      <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
      <Button variant="danger" fullWidth isPending={pending} onPress={onConfirm}><CircleStop aria-hidden size={16} />สิ้นสุด</Button>
    </>
  );
  return (
    <FinanceDialogFrame heading={`สิ้นสุด · ${row.name}?`} actions={actions} onClose={onClose}>
      <p className="text-body-md text-text-muted">{`นับถึง ${formatMonth(current)} แล้วหยุด · เดือนที่ผ่านมาไม่เปลี่ยน · ต้องการกลับมาใช้ = สร้างรายการใหม่`}</p>
    </FinanceDialogFrame>
  );
}
