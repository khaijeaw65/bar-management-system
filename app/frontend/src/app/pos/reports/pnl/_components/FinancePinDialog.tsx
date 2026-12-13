"use client";

import { Button } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PinPadInput } from "@/components/ui/PinPadInput";
import { FinanceDialogFrame } from "./FinanceDialogFrame";

const PIN_LENGTH = 4;

interface FinancePinDialogProps {
  title: string;
  confirmLabel: string;
  children: ReactNode;
  pending: boolean;
  error: string | null;
  onTyping: () => void;
  onConfirm: (pin: string) => void;
  onClose: () => void;
}

// R5 / ui.md: deletes need the owner's 4-digit PIN; a wrong one shows inline and the pad clears for the next try.
export function FinancePinDialog({ title, confirmLabel, children, pending, error, onTyping, onConfirm, onClose }: Readonly<FinancePinDialogProps>) {
  const [pin, setPin] = useState("");
  const confirm = () => {
    onConfirm(pin);
    setPin("");
  };
  const actions = (
    <>
      <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
      <Button variant="danger" fullWidth isDisabled={pending || pin.length !== PIN_LENGTH} onPress={confirm}>
        <Trash2 aria-hidden size={16} />
        {confirmLabel}
      </Button>
    </>
  );

  return (
    <FinanceDialogFrame heading={title} actions={actions} onClose={onClose}>
      {children}
      <p className="text-small text-text-muted">PIN เจ้าของ (4 หลัก)</p>
      <PinPadInput value={pin} error={error} disabled={pending} onChange={(next) => { setPin(next); onTyping(); }} />
      <p className="text-small text-text-faint">ลบแบบเก็บประวัติ · บันทึกในประวัติการแก้ไข (ใคร · เมื่อไร)</p>
    </FinanceDialogFrame>
  );
}
