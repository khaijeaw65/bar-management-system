import {
  TicketCheckInResultSchema,
  TicketDoorSummarySchema,
  TicketReportSchema,
  TicketSearchListSchema,
  type TicketCheckIn,
} from "@bar/contracts";
import { apiGet, apiPost } from "./client";

// The door and the owner's ticket report (BRIEF-143 / 151 routes). `lib/api/tickets.ts` is the kitchen's.
export function checkInTicket(body: TicketCheckIn) {
  return apiPost("/tickets/check-in", body, TicketCheckInResultSchema);
}

export function searchTickets(eventId: string, q: string) {
  return apiGet(`/tickets/search?${new URLSearchParams({ eventId, q }).toString()}`, TicketSearchListSchema);
}

export function getDoorSummary(eventId: string) {
  return apiGet(`/tickets/door-summary?${new URLSearchParams({ eventId }).toString()}`, TicketDoorSummarySchema);
}

export function getTicketReport(eventId: string) {
  return apiGet(`/events/${eventId}/tickets/report`, TicketReportSchema);
}
