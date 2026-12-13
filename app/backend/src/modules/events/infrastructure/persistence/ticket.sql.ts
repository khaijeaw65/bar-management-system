// Ticket hold SQL (BRIEF-141). The seat counts live in event.sql.ts (BRIEF-140) and are read after the event lock.

/**
 * P-3.4: `paid` holds plus `held` holds not expired at the writer's "now" ($3), for one normalised phone.
 * $3 is the writer's Clock read (P-3: one now for every rule of the hold); the seat count (BRIEF-140's
 * `heldCount`) uses Postgres `now()` — the same transaction's start, milliseconds apart on one host.
 */
export const PHONE_USE = `
  SELECT COALESCE(sum(qty), 0)::int AS used FROM ticket_hold
   WHERE event_id = $1 AND buyer_phone = $2
     AND (status = 'paid' OR (status = 'held' AND expires_at > $3))`;

/** P-5: buyer phones past their purge date, a batch at a time (same shape as the reservation purge). */
export const HOLD_PHONES_DUE_FOR_PURGE = `
  SELECT id FROM ticket_hold
   WHERE buyer_phone IS NOT NULL AND phone_purge_at < now()
   ORDER BY id
   LIMIT $1`;
