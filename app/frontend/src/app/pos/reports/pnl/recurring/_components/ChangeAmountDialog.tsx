"use client";

import type { RecurringExpense } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { Check, CircleStop, History, Play } from "lucide-react";
import { useState } from "react";
import { FinanceDialogFrame } from "../../_components/FinanceDialogFrame";
import { FinanceField } from "../../_components/FinanceField";
import { InfoLine } from "../../_components/InfoLine";
import { formatMonth, shiftMonth } from "../../_lib/months";
import { parseAmount, thb } from "../../_lib/money";

interface ChangeAmountDialogProps {
  row: RecurringExpense;
  current: string;
  pending: boolean;
  serverErrors: string[];
  onSave: (amount: string, firstMonth: string) => void;
  onClose: () => void;
}

// J2·2 · P-5: both effects as text, no month controls — the old one counts through this month, the new starts next.
export function ChangeAmountDialog({ row, current, pending, serverErrors, onSave, onClose }: Readonly<ChangeAmountDialogProps>) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const next = shiftMonth(current, 1);
  const amount = parseAmount(typed);
  const save = () => (amount === null ? setError("ต้องมากกว่า 0") : onSave(amount, next));
  const actions = (
    <>
      <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
      <Button fullWidth isPending={pending} onPress={save}><Check aria-hidden size={16} />บันทึกการเปลี่ยน</Button>
    </>
  );
  return (
    <FinanceDialogFrame heading={`เปลี่ยนจำนวน · ${row.name}`} actions={actions} onClose={onClose}>
      {serverErrors.length > 0 ? (
        <Alert status="danger" role="alert"><Alert.Content><Alert.Title>{serverErrors.join(" · ")}</Alert.Title></Alert.Content></Alert>
      ) : null}
      <InfoLine icon={History}>{`ตอนนี้ ${thb(row.amount)} / เดือน ตั้งแต่ ${formatMonth(row.activeFrom.slice(0, 7))} · เดือนที่ผ่านมาคงเดิม`}</InfoLine>
      <FinanceField label="จำนวนใหม่ / เดือน" value={typed} error={error} suffix="บาท" numeric onChange={(text) => { setTyped(text); setError(null); }} />
      <InfoLine icon={CircleStop}>{`อันเดิมสิ้นสุด ${formatMonth(current)} (นับถึงเดือนนี้)`}</InfoLine>
      <InfoLine icon={Play}>{`อันใหม่ ${amount === null ? "฿—" : thb(amount)} เริ่ม ${formatMonth(next)}`}</InfoLine>
    </FinanceDialogFrame>
  );
}
