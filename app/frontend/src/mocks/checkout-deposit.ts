import type { CheckoutRefund, PaymentConfirmedVia, PaymentMethod, VisitDeposit } from "@bar/contracts";
import { fromSatang, toSatang } from "@/lib/utils/money";

// BRIEF-137 P-9: the booking deposit at checkout, as E⑦ serves it (deposit-checkout.ts, payment.service.ts:160-192).
// Only the mock floor's T3 visit carries a deposit, and only while a spec sets the control. The control lives in
// sessionStorage and is read on every request, so `addInitScript` before the first load is enough.
export const CHECKOUT_STORAGE_KEY = "pos-mock-checkout";
export const depositVisitId = "20000000-0000-4000-8000-000000000003";
export const depositId = "e7000000-0000-4000-8000-000000000001";

/** How the deposit itself was paid; the whole-bill part and the held part carry these (deposit-checkout.ts:150-152). */
export const depositPaidWith: { method: PaymentMethod; confirmedVia: PaymentConfirmedVia } = {
  method: "promptpay",
  confirmedVia: "slip_verify",
};

const BILL_CHANGED_SATANG = 2000;

interface CheckoutControl {
  deposit: string;
  staleDeposit?: boolean;
  billChanged?: boolean;
}

export interface DepositRequest {
  reservationPaymentId?: string;
  refund?: CheckoutRefund;
}

export type DepositRefusal = { status: 400 | 409; code: string; message: string };

/** What a POST does with the deposit, after today's in-flight and nothing-to-pay checks. */
export type DepositDecision =
  | { kind: "plain" }
  | { kind: "stale"; refusal: DepositRefusal; deposit: string }
  | { kind: "billChanged"; refusal: DepositRefusal; extra: string }
  | { kind: "refuse"; refusal: DepositRefusal }
  | { kind: "whole" }
  | { kind: "held"; deposit: string; rest: string };

const ALREADY_APPLIED: DepositRefusal = { status: 409, code: "DEPOSIT_ALREADY_APPLIED", message: "มัดจำนี้ถูกใช้ไปแล้ว — โหลดบิลใหม่" };
const NO_REFUND: DepositRefusal = { status: 400, code: "VALIDATION_ERROR", message: "ระบุวิธีคืนเงินและหมายเหตุ" };
const BILL_CHANGED: DepositRefusal = { status: 409, code: "BILL_CHANGED", message: "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่" };

let applied = false;
let extraSatang = 0;

function readControl(): CheckoutControl | null {
  if (typeof sessionStorage === "undefined") return null;
  const stored = sessionStorage.getItem(CHECKOUT_STORAGE_KEY);
  return stored === null ? null : (JSON.parse(stored) as CheckoutControl);
}

/** A one-shot flag: true once, then written back without it. */
function takeFlag(flag: "staleDeposit" | "billChanged"): boolean {
  const control = readControl();
  if (!control?.[flag]) return false;
  sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify({ ...control, [flag]: false }));
  return true;
}

export function resetCheckoutDeposit(): void {
  applied = false;
  extraSatang = 0;
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
}

/** `VisitDetail.deposit`: only once paid (or applied) and above ฿0, else null (contracts visits.ts:77-82). */
export function visitDeposit(visitId: string): VisitDeposit | null {
  if (visitId !== depositVisitId) return null;
  const control = readControl();
  if (!control || toSatang(control.deposit) <= 0) return null;
  return { reservationPaymentId: depositId, amount: control.deposit, status: applied ? "applied" : "paid" };
}

/** Added to the visit's bill total once `billChanged` fired. */
export function billExtra(visitId: string): string {
  return visitId === depositVisitId ? fromSatang(extraSatang) : "0.00";
}

export function markDepositApplied(): void {
  applied = true;
}

export function decideDeposit(visitId: string, request: DepositRequest, remaining: string): DepositDecision {
  const deposit = visitDeposit(visitId);
  const usable = deposit?.status === "paid" ? deposit : null;
  if (usable && takeFlag("staleDeposit")) {
    applied = true;
    return { kind: "stale", refusal: ALREADY_APPLIED, deposit: usable.amount };
  }
  if (request.reservationPaymentId !== undefined && usable?.reservationPaymentId !== request.reservationPaymentId) {
    return { kind: "refuse", refusal: ALREADY_APPLIED };
  }
  if (!usable) return { kind: "plain" };
  const changeSatang = toSatang(usable.amount) - toSatang(remaining);
  if (changeSatang < 0) return { kind: "held", deposit: usable.amount, rest: fromSatang(-changeSatang) };
  if (changeSatang === 0) return { kind: "whole" };
  if (!request.refund) return { kind: "refuse", refusal: NO_REFUND };
  if (takeFlag("billChanged")) {
    extraSatang += BILL_CHANGED_SATANG;
    return { kind: "billChanged", refusal: BILL_CHANGED, extra: fromSatang(BILL_CHANGED_SATANG) };
  }
  if (toSatang(request.refund.amount) !== changeSatang) return { kind: "refuse", refusal: BILL_CHANGED };
  return { kind: "whole" };
}
