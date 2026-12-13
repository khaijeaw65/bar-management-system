import {
  PublicEventListSchema,
  PublicVenueSchema,
  ReservationRequestReceiptSchema,
  WholeBarAvailabilitySchema,
  type PublicEventList,
  type PublicVenue,
  type ReservationRequestReceipt,
  type ReservationRequestWrite,
  type WholeBarAvailability,
} from "@bar/contracts";
import { apiGet, apiPost } from "./client";

// P-7: a send that hangs longer than this is reported as failed; the guest may send again.
const REQUEST_TIMEOUT_MS = 15_000;

export function getPublicVenue(): Promise<PublicVenue> {
  return apiGet("/public/venue", PublicVenueSchema);
}

export function getPublicEvents(): Promise<PublicEventList> {
  return apiGet("/public/events", PublicEventListSchema);
}

/** `month` = YYYY-MM. */
export function getWholeBarAvailability(month: string): Promise<WholeBarAvailability> {
  return apiGet(`/public/whole-bar-availability?month=${encodeURIComponent(month)}`, WholeBarAvailabilitySchema);
}

export function sendReservationRequest(body: ReservationRequestWrite): Promise<ReservationRequestReceipt> {
  return apiPost("/public/reservation-requests", body, ReservationRequestReceiptSchema, { timeout: REQUEST_TIMEOUT_MS });
}
