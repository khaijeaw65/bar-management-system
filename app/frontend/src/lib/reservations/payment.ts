import type {
  ForfeitReservationPayment,
  PaymentMethod,
  PermissionCode,
  RecordReservationPayment,
  RefundReservationPayment,
  Reservation,
  ReservationDepositStatus,
  ReservationPaymentKind,
  ReservationRefundMethod,
} from "@bar/contracts";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";
import { SLIP_COPY } from "@/lib/payment/slip-copy";
import { DEPOSIT_WORD, shortBaht } from "@/lib/reservations/rows";
import { formatTHB } from "@/lib/utils/format";

// BRIEF-136 P-2 – P-9: what the deposit / fee badge, sheet and resolve dialog say and send. No React here.

const WORD: Record<ReservationPaymentKind, string> = { deposit: "มัดจำ", fee: "ค่าเหมาร้าน" };

export interface Money {
  amount: string;
  status: ReservationDepositStatus;
}

export function moneyOf(row: Reservation, kind: ReservationPaymentKind): Money | null {
  const amount = kind === "deposit" ? row.depositAmount : row.feeAmount;
  const status = kind === "deposit" ? row.depositStatus : row.feeStatus;
  return amount === null || status === null ? null : { amount, status };
}

/** E⑥ guards: collecting a deposit needs reservation:write; the fee, refund and forfeit event:manage. */
export const COLLECT_PERMISSION: Record<ReservationPaymentKind, PermissionCode> = { deposit: "reservation:write", fee: "event:manage" };

/** P-2: the badge is a button only for pending money on a booked / arrived booking the person may collect. */
export function canCollect(row: Reservation, kind: ReservationPaymentKind, can: (code: PermissionCode) => boolean): boolean {
  const open = row.status === "booked" || row.status === "arrived";
  return open && moneyOf(row, kind)?.status === "pending" && can(COLLECT_PERMISSION[kind]);
}

/** P-2: "รับมัดจำ คุณซี ฿200.00" · "รับค่าเหมาร้าน คุณพลอย ฿5,000.00". */
export function collectLabel(row: Reservation, kind: ReservationPaymentKind, money: Money): string {
  return `รับ${WORD[kind]} ${row.guestName} ${formatTHB(money.amount)}`;
}

/** P-2: "ค่าเหมา ฿5,000 รอสลิป" — a whole bar's second badge; null when it has no fee. */
export function feeText(row: Reservation): string | null {
  const fee = moneyOf(row, "fee");
  return fee === null ? null : `ค่าเหมา ฿${shortBaht(fee.amount)} ${DEPOSIT_WORD[fee.status]}`;
}

/** P-3: "มัดจำ ฿200.00 · คุณซี 2 คน" · "ค่าเหมาร้าน ฿5,000.00 · คุณพลอย 40 คน". */
export function sheetTitle(row: Reservation, kind: ReservationPaymentKind, money: Money): string {
  return `${WORD[kind]} ${formatTHB(money.amount)} · ${row.guestName} ${row.headcount} คน`;
}

/** AC 3: the QR tab's refusal; null for any other error (P-9). */
export function qrRefusal(error: unknown): { title: string; body: string } | null {
  const body = "ให้เจ้าของตั้งใน ตั้งค่า › ร้าน › การชำระเงิน · ระหว่างนี้ใช้ บันทึกเอง";
  if (!(error instanceof ApiError)) return null;
  if (error.code === "PROMPTPAY_NOT_SET") return { title: "ยังไม่ได้ตั้งพร้อมเพย์ของร้าน", body };
  if (error.code === "PAYMENT_MODE_UNAVAILABLE") return { title: "โหมดการชำระเงินนี้ยังไม่พร้อม", body };
  return null;
}

export const SLIP_REFUSAL_BODY = "ขอสลิปใหม่จากลูกค้า หรือบันทึกเอง (ต้องใส่เหตุผล)";

/** P-5: every SLIP_* refusal stays in the slip tab, whatever its status; the amount copy speaks of the locked amount. */
export function slipRefusal(error: unknown): string | null {
  if (!(error instanceof ApiError) || !error.code.startsWith("SLIP_")) return null;
  if (error.code === "SLIP_AMOUNT_SHORT") return "ยอดในสลิปน้อยกว่ายอดที่ล็อก";
  return SLIP_COPY[error.code] ?? error.message;
}

export interface RecordForm {
  method: PaymentMethod;
  note: string;
}

export const RECORD_NOTE_REQUIRED = "ใส่เหตุผลที่บันทึกเอง";

/** P-6: the note is optional unless a slip was refused in this sheet; a blank note is left out. */
export function recordBody(form: RecordForm, slipRefused: boolean): { body: RecordReservationPayment } | { error: string } {
  const note = form.note.trim();
  if (note === "" && slipRefused) return { error: RECORD_NOTE_REQUIRED };
  return { body: note === "" ? { method: form.method } : { method: form.method, note } };
}

export type ResolveChoice = "refund" | "forfeit";
export const RESOLVE_REASONS = ["ลูกค้ายกเลิก", "ไม่มา"] as const;
export type ResolveReason = (typeof RESOLVE_REASONS)[number];

export interface ResolveForm {
  choice: ResolveChoice;
  reason: ResolveReason;
  method: ReservationRefundMethod;
  note: string;
}

export const REFUND_NOTE_REQUIRED = "กรุณาระบุหมายเหตุการคืนเงิน";

export type ResolveRequest =
  | { action: "refund"; body: RefundReservationPayment }
  | { action: "forfeit"; body: ForfeitReservationPayment }
  | { error: string };

/** P-8: sent note = "{เหตุ}" or "{เหตุ} · {typed note}"; a refund needs a typed note. */
export function resolveRequest(form: ResolveForm): ResolveRequest {
  const typed = form.note.trim();
  const note = typed === "" ? form.reason : `${form.reason} · ${typed}`;
  if (form.choice === "forfeit") return { action: "forfeit", body: { note } };
  return typed === "" ? { error: REFUND_NOTE_REQUIRED } : { action: "refund", body: { method: form.method, note } };
}

/** P-8: "มัดจำ ฿400.00 · คุณคิม 4 คน (ยกเลิกแล้ว)". */
export const resolveTitle = (row: Reservation, kind: ReservationPaymentKind, money: Money) => `${sheetTitle(row, kind, money)} (ยกเลิกแล้ว)`;
export const resolveInfo = (kind: ReservationPaymentKind) => `จ่ายแล้ว — เลือกว่าจะทำอะไรกับ${WORD[kind]}`;
export const choiceLabel = (kind: ReservationPaymentKind, choice: ResolveChoice) =>
  choice === "refund" ? `คืน${WORD[kind]}` : `ริบ${WORD[kind]} (รายได้อื่น)`;
/** "คืนมัดจำ ฿400.00" · "ริบค่าเหมาร้าน ฿5,000.00". */
export const resolveButton = (kind: ReservationPaymentKind, choice: ResolveChoice, money: Money) =>
  `${choice === "refund" ? "คืน" : "ริบ"}${WORD[kind]} ${formatTHB(money.amount)}`;
/** P-7: the row's button that opens the resolve dialog. */
export const resolveAction = (kind: ReservationPaymentKind) => (kind === "deposit" ? "คืน / ริบมัดจำ" : "คืน / ริบค่าเหมา");

/** P-7: the kinds of a cancelled booking's money still paid — each gets its own resolve button. */
export function resolveKinds(row: Reservation): ReservationPaymentKind[] {
  if (row.status !== "cancelled") return [];
  return (["deposit", "fee"] as const).filter((kind) => moneyOf(row, kind)?.status === "paid");
}

export type PaymentDone = "collect" | ResolveChoice;

/** P-9: "รับมัดจำแล้ว · คุณซี ฿200.00" · "คืนมัดจำแล้ว · …" · "ริบค่าเหมาร้านแล้ว · …". */
export function doneToast(row: Reservation, kind: ReservationPaymentKind, money: Money, done: PaymentDone): string {
  const verb = { collect: "รับ", refund: "คืน", forfeit: "ริบ" }[done];
  return `${verb}${WORD[kind]}แล้ว · ${row.guestName} ${formatTHB(money.amount)}`;
}

export type PaymentFailure = { kind: "denied" } | { kind: "changed"; toast: string } | { kind: "alert"; title: string };

/** P-9: 403 → the app's toast; changed elsewhere / gone → toast, close, refetch; others → an Alert in the dialog. */
export function paymentFailure(error: unknown, kind: ReservationPaymentKind): PaymentFailure {
  if (isPermissionDenied(error)) return { kind: "denied" };
  if (!(error instanceof ApiError) || error.code === "NETWORK_ERROR") return { kind: "alert", title: "บันทึกไม่สำเร็จ — ลองอีกครั้ง" };
  const changed = error.code === "RESERVATION_NOT_OPEN" || error.code === "INVALID_STATE_TRANSITION" || error.status === 404;
  return changed ? { kind: "changed", toast: `${WORD[kind]}นี้เปลี่ยนสถานะแล้ว` } : { kind: "alert", title: error.message };
}
