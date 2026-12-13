import type { CheckoutRefund, CreatePayment, Payment, PaymentAttempt, PaymentMethod, VisitDetail } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";
import { fromSatang, toSatang } from "@/lib/utils/money";

// BRIEF-137: a paid booking deposit at checkout (E⑦, DR-039 step 4 as amended by DR-053). The server computes the
// parts and checks the change; these rules only decide what the cashier sees and what the request carries.

export type RefundMethod = CheckoutRefund["method"];

export interface RefundForm {
  method: RefundMethod;
  note: string;
}

export const emptyRefund: RefundForm = { method: "transfer", note: "" };

/** P-2: the deposit taken off what is left (`bill.remaining` — the server does not subtract it). */
export interface DepositView {
  reservationPaymentId: string;
  amount: string;
  /** What staff still collect: left − deposit, ฿0.00 when the deposit covers it. */
  rest: string;
  /** What goes back to the guest: deposit − left, ฿0.00 unless the deposit is larger. */
  change: string;
  /** Deposit ≥ left: the bill closes with one request, no method cards. */
  covers: boolean;
}

/** A `paid` deposit above ฿0; `applied` or null → today's checkout (an applied deposit is already in `bill.paid`). */
export function depositView(visit: VisitDetail): DepositView | null {
  const deposit = visit.deposit;
  if (deposit?.status !== "paid" || toSatang(deposit.amount) <= 0) return null;
  const restSatang = toSatang(visit.bill.remaining) - toSatang(deposit.amount);
  return {
    reservationPaymentId: deposit.reservationPaymentId,
    amount: deposit.amount,
    rest: fromSatang(Math.max(restSatang, 0)),
    change: fromSatang(Math.max(-restSatang, 0)),
    covers: restSatang <= 0,
  };
}

export function hasChange(view: DepositView): boolean {
  return toSatang(view.change) > 0;
}

/** The line under the h2 (board `CO.sub`). */
export function depositLine(view: DepositView): string {
  return hasChange(view) ? "บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ" : "มัดจำหักจากบิลนี้";
}

/**
 * P-3: the part staff act on — part 2 of a held pair, part 1 of every other attempt. The held deposit part
 * (part 1 of 2) is never shown, cancelled or confirmed: the server refuses it and moves it with part 2.
 */
export function actingPart(attempt: PaymentAttempt): Payment | null {
  return attempt.parts.find((part) => part.partNo === part.partCount) ?? null;
}

/** P-5: the contract's messages (`CheckoutRefundSchema.note`: trimmed, 1–500). */
export function refundNoteError(note: string): string | null {
  const trimmed = note.trim();
  if (!trimmed) return "ระบุวิธีคืนเงินและหมายเหตุ";
  if (trimmed.length > 500) return "หมายเหตุยาวเกิน 500 ตัวอักษร";
  return null;
}

/**
 * P-1: no usable deposit → today's body. A usable one always rides along; when it covers what is left the server
 * makes no QR, so `method` is "cash" and the change goes in `refund` (its amount proves the screen was current).
 */
export function paymentBody(view: DepositView | null, method: PaymentMethod, refund: RefundForm): CreatePayment {
  if (!view) return { method, mode: "merge" };
  if (!view.covers) return { method, mode: "merge", reservationPaymentId: view.reservationPaymentId };
  const whole: CreatePayment = { method: "cash", mode: "merge", reservationPaymentId: view.reservationPaymentId };
  if (!hasChange(view)) return whole;
  return { ...whole, refund: { method: refund.method, note: refund.note.trim(), amount: view.change } };
}

/** P-7: the Toast once a covered bill closes. */
export function closedToast(view: DepositView): string {
  return hasChange(view) ? `ปิดบิลแล้ว · คืนลูกค้า ${formatTHB(view.change)}` : `ปิดบิลแล้ว · หักมัดจำ ${formatTHB(view.amount)}`;
}

/** P-6: the two refusals that reload the bill. */
export const depositRefusals = {
  DEPOSIT_ALREADY_APPLIED: { title: "มัดจำนี้หักไปแล้ว", description: "โหลดบิลใหม่แล้ว — ตรวจยอดก่อนชำระอีกครั้ง" },
  BILL_CHANGED: { title: "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่", description: "ตรวจยอดคืนใหม่แล้วกดปิดบิลอีกครั้ง" },
} as const;

export type DepositRefusal = keyof typeof depositRefusals;
