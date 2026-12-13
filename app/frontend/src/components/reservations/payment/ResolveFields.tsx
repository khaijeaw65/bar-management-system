import type { ReservationPaymentKind, ReservationRefundMethod } from "@bar/contracts";
import { ArrowLeftRight, HandCoins } from "lucide-react";
import type { ReactNode } from "react";
import type { ResolveState } from "@/hooks/useResolvePayment";
import { choiceLabel, RESOLVE_REASONS, type ResolveChoice, type ResolveReason } from "@/lib/reservations/payment";
import { NoteField } from "./NoteField";
import { PaymentRadios } from "./PaymentRadios";

const METHODS: ReadonlyArray<{ value: ReservationRefundMethod; label: string }> = [
  { value: "transfer", label: "โอน" },
  { value: "cash", label: "เงินสด" },
];
const REASONS: ReadonlyArray<{ value: ResolveReason; label: string }> = RESOLVE_REASONS.map((reason) => ({ value: reason, label: reason }));

// P-8: refund or forfeit, why, how it goes back (refund only), and the note (required for a refund).
export function ResolveFields({ kind, state }: Readonly<{ kind: ReservationPaymentKind; state: ResolveState }>) {
  const { form, edit } = state;
  const choices: ReadonlyArray<{ value: ResolveChoice; label: string; icon: ReactNode }> = [
    { value: "refund", label: choiceLabel(kind, "refund"), icon: <ArrowLeftRight aria-hidden size={16} /> },
    { value: "forfeit", label: choiceLabel(kind, "forfeit"), icon: <HandCoins aria-hidden size={16} /> },
  ];
  return (
    <>
      <PaymentRadios legend="ทำอะไรกับเงินนี้" name="resolve-choice" value={form.choice} options={choices} onChange={(choice) => edit({ choice })} />
      <PaymentRadios legend="เหตุ" name="resolve-reason" value={form.reason} options={REASONS} inline onChange={(reason) => edit({ reason })} />
      {form.choice === "refund" ? (
        <PaymentRadios legend="วิธีคืน" name="resolve-method" value={form.method} options={METHODS} inline onChange={(method) => edit({ method })} />
      ) : null}
      <NoteField value={form.note} error={form.error} onChange={(note) => edit({ note })} />
    </>
  );
}
