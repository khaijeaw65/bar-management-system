import { TicketHoldSchema, type TicketHold } from "@bar/contracts";

// P-3: the hold survives a reload in sessionStorage. Only the 201 body is kept — never the name or the phone.
// Storage can throw (private mode, quota, blocked): the page then works without the reload safety.

const DAY_MS = 86_400_000;
const keyOf = (eventId: string) => `ticket-hold:${eventId}`;

export function dropHold(eventId: string): void {
  try {
    sessionStorage.removeItem(keyOf(eventId));
  } catch (error) {
    console.warn("ticket hold not removed", error);
  }
}

export function saveHold(hold: TicketHold): void {
  try {
    sessionStorage.setItem(keyOf(hold.eventId), JSON.stringify(hold));
  } catch (error) {
    console.warn("ticket hold not saved", error);
  }
}

/** A value that is not readable JSON is no hold (P-3). */
function storedValue(eventId: string): unknown {
  try {
    const raw = sessionStorage.getItem(keyOf(eventId));
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch (error) {
    console.warn("ticket hold not read", error);
    return null;
  }
}

/** The kept hold, unless it expired more than 24 h ago (then it is dropped). */
export function readHold(eventId: string, now: number): TicketHold | null {
  const parsed = TicketHoldSchema.safeParse(storedValue(eventId));
  if (!parsed.success) return null;
  if (now - Date.parse(parsed.data.expiresAt) > DAY_MS) {
    dropHold(eventId);
    return null;
  }
  return parsed.data;
}
