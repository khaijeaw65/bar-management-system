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

// Slip → issue (BRIEF-142). `ticket` has no audit columns, so its rows are written here by raw SQL (§4).

const SLIP_HOLD_COLUMNS = 'id, event_id, qty, amount, status, slip_trans_ref';

/** P-2: the first read, no lock — EasySlip runs after it, outside any transaction. */
export const SLIP_HOLD = `SELECT ${SLIP_HOLD_COLUMNS} FROM ticket_hold WHERE id = $1`;

/**
 * P-3.2 / P-3.4: taken after the event row lock. Expiry is judged with `clock_timestamp()`, not `now()` (the
 * transaction's start, which may be before a wait on that lock): a hold transaction that already counted this hold
 * as expired took the same lock and finished first, so judging at lock time sees what it saw (I-2). The seat count
 * (`heldCount`) still uses `now()`, so `in_held_count` tells the writer whether this hold's seats are already in it.
 */
export const LOCK_SLIP_HOLD = `
  SELECT ${SLIP_HOLD_COLUMNS}, expires_at <= clock_timestamp() AS is_expired, expires_at > now() AS in_held_count
    FROM ticket_hold WHERE id = $1
     FOR UPDATE`;

/** P-3.7: codes of the batch the event already uses; safe because the event row is locked. */
export const EXISTING_CODES = `SELECT short_code FROM ticket WHERE event_id = $1 AND short_code = ANY($2::text[])`;

export const INSERT_TICKETS = `
  INSERT INTO ticket (id, event_id, hold_id, short_code, code_hash)
  SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::text[])`;

/** Byte order (`C`), so the order matches the issue writer's sort whatever the database collation. */
export const TICKETS_OF_HOLD = `
  SELECT id, short_code, checked_in_at FROM ticket WHERE hold_id = $1 ORDER BY short_code COLLATE "C"`;

/** P-4: every ticket of the hold gets its new hash in one statement. */
export const ROTATE_TOKENS = `
  UPDATE ticket t SET code_hash = v.code_hash
    FROM unnest($1::uuid[], $2::text[]) AS v(id, code_hash)
   WHERE t.id = v.id`;

/** P-5: the event and buyer of the ticket the token belongs to; no phone, no amount. */
export const PURCHASE_BY_TOKEN_HASH = `
  SELECT t.hold_id, e.id AS event_id, e.title, e.starts_at, e.ends_at, e.poster_key, h.buyer_name
    FROM ticket t
    JOIN ticket_hold h ON h.id = t.hold_id
    JOIN event e ON e.id = t.event_id
   WHERE t.code_hash = $1`;
