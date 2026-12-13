"use client";

import type { Reservation, ReservationPaymentKind } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Info } from "lucide-react";
import { useResolvePayment } from "@/hooks/useResolvePayment";
import { resolveButton, resolveInfo, resolveTitle, type Money } from "@/lib/reservations/payment";
import { RequestShell } from "../confirm/RequestShell";
import { PaymentAlert } from "./PaymentAlert";
import { ResolveFields } from "./ResolveFields";

interface ResolveDialogProps {
  row: Reservation;
  kind: ReservationPaymentKind;
  money: Money;
  onClose: () => void;
}

// bk cancel refund / forfeit, no-show — the money part (P-8), opened from a รอคืน / ริบ row; a bottom sheet below 640 px.
export function ResolveDialog({ row, kind, money, onClose }: Readonly<ResolveDialogProps>) {
  const state = useResolvePayment(row, kind, money, onClose);
  const footer = (
    <div className="grid w-full grid-cols-2 gap-2">
      <Button variant="secondary" className="min-h-11 w-full" onPress={onClose}>ยกเลิก</Button>
      <Button variant={state.form.choice === "forfeit" ? "danger" : "primary"} className="min-h-11 w-full" isDisabled={state.busy} onPress={state.submit}>
        {resolveButton(kind, state.form.choice, money)}
      </Button>
    </div>
  );
  return (
    <RequestShell title={resolveTitle(row, kind, money)} onClose={onClose} footer={footer}>
      <p className="flex items-center gap-2 rounded-card bg-info-bg p-3 text-small text-info-fg">
        <Info aria-hidden size={16} />
        {resolveInfo(kind)}
      </p>
      {state.alert ? <PaymentAlert title={state.alert} /> : null}
      <ResolveFields kind={kind} state={state} />
    </RequestShell>
  );
}
