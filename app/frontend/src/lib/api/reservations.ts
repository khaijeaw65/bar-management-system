import {
  ReservationArriveResultSchema,
  ReservationListSchema,
  ReservationPaymentQrSchema,
  ReservationPaymentViewSchema,
  ReservationSchema,
  type ConfirmSeatRequest,
  type ConfirmWholeBar,
  type ForfeitReservationPayment,
  type RecordReservationPayment,
  type RefundReservationPayment,
  type ReservationExtend,
  type ReservationPaymentKind,
  type ReservationSeatsWrite,
} from "@bar/contracts";
import { apiGet, apiPatch, apiPost } from "./client";

export const RESERVATIONS_KEY = ["reservations"] as const;

/** Rows whose startsAt is in [from, to) — at most 31 days (ReservationListQuerySchema). */
export function getReservations(from: string, to: string) {
  const query = new URLSearchParams({ from, to });
  return apiGet(`/reservations?${query.toString()}`, ReservationListSchema);
}

export function createReservation(body: ReservationSeatsWrite, idempotencyKey: string) {
  return apiPost("/reservations", body, ReservationSchema, { idempotencyKey });
}

export function updateReservation(id: string, body: ReservationSeatsWrite) {
  return apiPatch(`/reservations/${id}`, body, ReservationSchema);
}

export function arriveReservation(id: string, tableSeatId: string) {
  return apiPost(`/reservations/${id}/arrive`, { tableSeatId }, ReservationArriveResultSchema);
}

export function extendReservation(id: string, minutes: ReservationExtend["minutes"]) {
  return apiPost(`/reservations/${id}/extend`, { minutes }, ReservationSchema);
}

export function cancelReservation(id: string) {
  return apiPost(`/reservations/${id}/cancel`, {}, ReservationSchema);
}

/** BRIEF-129 P-3: a guest seat request → booked with tables, release and deposit. No Idempotency-Key on this route. */
export function confirmReservation(id: string, body: ConfirmSeatRequest) {
  return apiPost(`/reservations/${id}/confirm`, body, ReservationSchema);
}

/** A guest request (either scope) → declined. The route takes no body; `{}` as cancelReservation sends. */
export function declineReservation(id: string) {
  return apiPost(`/reservations/${id}/decline`, {}, ReservationSchema);
}

/** BRIEF-129 P-6: the owner confirms a whole-bar request with its fee and deposit. */
export function confirmWholeBar(id: string, body: ConfirmWholeBar) {
  return apiPost(`/reservations/whole-bar/${id}/confirm`, body, ReservationSchema);
}

/** BRIEF-136 P-11: the owner cancels a booked whole bar (its private event too). The route takes no body. */
export function cancelWholeBar(id: string) {
  return apiPost(`/reservations/whole-bar/${id}/cancel`, {}, ReservationSchema);
}

// BRIEF-136 P-1: E⑥ deposit (`reservation:write`) and whole-bar fee (`event:manage`) routes; refund / forfeit need `event:manage`.
const paymentPath = (id: string, kind: ReservationPaymentKind, action: string) => `/reservations/${id}/${kind}/${action}`;

/** Amount-locked PromptPay QR for a pending payment. The route takes no body. */
export function paymentQr(id: string, kind: ReservationPaymentKind) {
  return apiPost(paymentPath(id, kind, "qr"), undefined, ReservationPaymentQrSchema);
}

/** A slip image (base64 from resizeSlipImage, VerifySlipSchema) checked against the locked amount. */
export function paymentSlip(id: string, kind: ReservationPaymentKind, body: { image: string }) {
  return apiPost(paymentPath(id, kind, "slip"), body, ReservationPaymentViewSchema);
}

export function paymentRecord(id: string, kind: ReservationPaymentKind, body: RecordReservationPayment) {
  return apiPost(paymentPath(id, kind, "record"), body, ReservationPaymentViewSchema);
}

export function paymentRefund(id: string, kind: ReservationPaymentKind, body: RefundReservationPayment) {
  return apiPost(paymentPath(id, kind, "refund"), body, ReservationPaymentViewSchema);
}

export function paymentForfeit(id: string, kind: ReservationPaymentKind, body: ForfeitReservationPayment) {
  return apiPost(paymentPath(id, kind, "forfeit"), body, ReservationPaymentViewSchema);
}
