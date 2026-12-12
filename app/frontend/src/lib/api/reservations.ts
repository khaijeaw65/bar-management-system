import {
  ReservationArriveResultSchema,
  ReservationListSchema,
  ReservationSchema,
  type ReservationExtend,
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
