import {
  PublicETicketSchema,
  PublicEventListSchema,
  PublicVenueSchema,
  ReservationRequestReceiptSchema,
  TicketHoldSchema,
  TicketPurchaseSchema,
  WholeBarAvailabilitySchema,
  type CreateTicketHold,
  type PublicETicket,
  type PublicEventList,
  type PublicVenue,
  type ReservationRequestReceipt,
  type ReservationRequestWrite,
  type TicketHold,
  type TicketPurchase,
  type TicketSlip,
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

// Ticketing (BRIEF-146): hold, slip, e-ticket. A hold or slip that hangs ends like any failed send.
export function createTicketHold(eventId: string, body: CreateTicketHold, idempotencyKey: string): Promise<TicketHold> {
  const path = `/public/events/${encodeURIComponent(eventId)}/holds`;
  return apiPost(path, body, TicketHoldSchema, { idempotencyKey, timeout: REQUEST_TIMEOUT_MS });
}

export function sendTicketSlip(holdId: string, body: TicketSlip): Promise<TicketPurchase> {
  const path = `/public/holds/${encodeURIComponent(holdId)}/slip`;
  return apiPost(path, body, TicketPurchaseSchema, { timeout: REQUEST_TIMEOUT_MS });
}

export function getETicket(token: string): Promise<PublicETicket> {
  return apiGet(`/public/tickets/${encodeURIComponent(token)}`, PublicETicketSchema);
}
