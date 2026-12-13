import {
  CurrentShiftSchema,
  HandConfirmedItemSchema,
  RestockChecklistResultSchema,
  ShiftDetailSchema,
  ShiftListSchema,
  ShiftSchema,
  type OpenShiftBody,
  type ReviewShiftBody,
} from "@bar/contracts";
import { apiDelete, apiGet, apiPost } from "./client";

// BRIEF-130 P-3: the S① / S② shift API. No Idempotency-Key on open, close or the checklist (state-guarded, P-7).
export const CURRENT_SHIFT_KEY = ["shift", "current"] as const;

/** 409 NO_OPEN_SHIFT = no open shift (the open state), not an error. */
export function getCurrentShift() {
  return apiGet("/shifts/current", CurrentShiftSchema);
}

export function openShift(body: OpenShiftBody) {
  return apiPost("/shifts", body, ShiftSchema);
}

export function checkPayment(paymentId: string) {
  return apiPost(`/shifts/current/payments/${paymentId}/check`, {}, HandConfirmedItemSchema);
}

export function uncheckPayment(paymentId: string) {
  return apiDelete(`/shifts/current/payments/${paymentId}/check`, HandConfirmedItemSchema);
}

export function sendRestockChecklist(itemIds: string[]) {
  return apiPost("/shifts/current/restock-checklist", { itemIds }, RestockChecklistResultSchema);
}

export function closeShift() {
  return apiPost("/shifts/current/close", {}, ShiftDetailSchema);
}

// BRIEF-133 P-3: the back-office history, the closed summary and the owner's review.
export function getShifts(from: string, to: string) {
  return apiGet(`/shifts?from=${from}&to=${to}`, ShiftListSchema);
}

export function getShift(id: string) {
  return apiGet(`/shifts/${id}`, ShiftDetailSchema);
}

/** First review wins (S① P-8): a repeat answers the stored reviewer. */
export function reviewShift(id: string, body: ReviewShiftBody) {
  return apiPost(`/shifts/${id}/review`, body, ShiftSchema);
}
