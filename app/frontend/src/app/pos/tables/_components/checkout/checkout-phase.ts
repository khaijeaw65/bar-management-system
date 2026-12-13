import type { ManualConfirmReason, Payment, PaymentMethod } from "@bar/contracts";
import { emptyRefund, type RefundForm, type RefundMethod } from "./deposit";

export type CheckoutPhase =
  | { name: "boot" }
  | { name: "choose"; method: PaymentMethod; received: string; refund: RefundForm; refundError: string | null }
  | { name: "pending"; payment: Payment }
  | { name: "paid"; payment: Payment }
  | { name: "expired"; payment: Payment }
  | { name: "manual"; payment: Payment; reason: ManualConfirmReason | ""; note: string };

export type ChoosePhase = Extract<CheckoutPhase, { name: "choose" }>;

export type CheckoutAction =
  | { type: "resume"; payment: Payment }
  | { type: "start" }
  | { type: "method"; method: PaymentMethod }
  | { type: "received"; value: string }
  | { type: "pending"; payment: Payment }
  | { type: "paid"; payment: Payment }
  | { type: "to-choose" }
  | { type: "manual" }
  | { type: "back" }
  | { type: "reason"; reason: ManualConfirmReason }
  | { type: "note"; note: string }
  | { type: "refund-method"; method: RefundMethod }
  | { type: "refund-note"; note: string }
  | { type: "refund-error"; error: string | null }
  | { type: "sync"; payment: Payment };

export const bootPhase: CheckoutPhase = { name: "boot" };

function choose(method: PaymentMethod = "promptpay"): CheckoutPhase {
  return { name: "choose", method, received: "", refund: emptyRefund, refundError: null };
}

/** P-5: the refund method and note survive a bill reload — the phase stays on choose while the visit refetches. */
function refundPhase(phase: CheckoutPhase, action: CheckoutAction): CheckoutPhase {
  if (phase.name !== "choose") return phase;
  if (action.type === "refund-method") return { ...phase, refund: { ...phase.refund, method: action.method } };
  if (action.type === "refund-note") return { ...phase, refund: { ...phase.refund, note: action.note }, refundError: null };
  if (action.type === "refund-error") return { ...phase, refundError: action.error };
  return phase;
}

function fromStatus(payment: Payment): CheckoutPhase {
  if (payment.status === "completed") return { name: "paid", payment };
  if (payment.status === "cancelled" && payment.statusReason === "expired") return { name: "expired", payment };
  if (payment.status === "cancelled") return choose();
  return { name: "pending", payment };
}

function manualPhase(phase: CheckoutPhase, action: CheckoutAction): CheckoutPhase {
  if (phase.name !== "manual") return phase;
  if (action.type === "back") return { name: "pending", payment: phase.payment };
  if (action.type === "reason") return { ...phase, reason: action.reason, note: action.reason === "other" ? phase.note : "" };
  if (action.type === "note") return { ...phase, note: action.note };
  return phase;
}

export function checkoutPhase(phase: CheckoutPhase, action: CheckoutAction): CheckoutPhase {
  switch (action.type) {
    case "resume":
      return phase.name === "boot" ? { name: "pending", payment: action.payment } : phase;
    case "start":
      return phase.name === "boot" ? choose() : phase;
    case "method":
      return phase.name === "choose" ? { ...phase, method: action.method, received: "" } : phase;
    case "received":
      return phase.name === "choose" ? { ...phase, received: action.value } : phase;
    case "pending":
      return { name: "pending", payment: action.payment };
    case "paid":
      return { name: "paid", payment: action.payment };
    case "to-choose":
      return phase.name === "choose" ? phase : choose();
    case "manual":
      return phase.name === "pending" ? { name: "manual", payment: phase.payment, reason: "", note: "" } : phase;
    case "sync":
      return fromStatus(action.payment);
    case "refund-method":
    case "refund-note":
    case "refund-error":
      return refundPhase(phase, action);
    default:
      return manualPhase(phase, action);
  }
}
