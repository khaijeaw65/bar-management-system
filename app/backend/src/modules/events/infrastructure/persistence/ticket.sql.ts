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

// Door (BRIEF-143). One conditional UPDATE is the only write of a check-in (P-2, I-1).

/** P-2 / P-3: the ticket of this event with this code, with its hold's buyer and size. */
export const DOOR_TICKET = `
  SELECT t.id, t.hold_id, t.short_code, h.buyer_name, h.qty
    FROM ticket t
    JOIN ticket_hold h ON h.id = t.hold_id
   WHERE t.event_id = $1 AND t.short_code = $2`;

/**
 * P-2: only asked when this event has no such code — tells "wrong event" from "not found". BRIEF-151 P-2: names the
 * other event that starts last (the one the guest most likely means); the id breaks a tie so the answer is stable.
 */
export const OTHER_EVENT_OF_CODE = `
  SELECT e.title, e.starts_at
    FROM ticket t
    JOIN event e ON e.id = t.event_id
   WHERE t.short_code = $2 AND t.event_id <> $1
   ORDER BY e.starts_at DESC, e.id DESC
   LIMIT 1`;

/** P-2 (I-1): two devices race here; the row lock makes the second see `checked_in_at` set and change nothing. */
export const CHECK_IN = `
  UPDATE ticket SET checked_in_at = now(), checked_in_by = $2
   WHERE id = $1 AND checked_in_at IS NULL
  RETURNING checked_in_at`;

/** P-2: safe to read after a 0-row update because nothing ever sets `checked_in_at` back to NULL (no undo). */
export const CHECK_IN_RECORD = `
  SELECT t.checked_in_at, s.display_name
    FROM ticket t
    LEFT JOIN staff_user s ON s.id = t.checked_in_by
   WHERE t.id = $1`;

/** Q9: search only while the night is on — an event that ended 12 h ago or more is out of reach. */
export const IN_DOOR_WINDOW = `
  SELECT EXISTS (SELECT 1 FROM event WHERE id = $1 AND ends_at > now() - interval '12 hours') AS found`;

/** BRIEF-151 P-1: the door counter, asked only after the door window check. */
export const DOOR_SUMMARY = `
  SELECT count(*)::int AS sold, count(*) FILTER (WHERE checked_in_at IS NOT NULL)::int AS checked_in
    FROM ticket
   WHERE event_id = $1`;

/**
 * P-4: $2 is the escaped name pattern (wildcards literal, `\\` the escape); $3 the digits of q, set only for 4 or
 * more — a suffix of the phone's digits. Byte order, so the order does not move with the database collation.
 */
export const SEARCH_TICKETS = `
  SELECT t.short_code, h.buyer_name, right(regexp_replace(h.buyer_phone, '\\D', '', 'g'), 4) AS phone_last4,
         t.checked_in_at
    FROM ticket t
    JOIN ticket_hold h ON h.id = t.hold_id
   WHERE t.event_id = $1
     AND (h.buyer_name ILIKE '%' || $2 || '%' ESCAPE '\\'
          OR ($3::text IS NOT NULL AND regexp_replace(h.buyer_phone, '\\D', '', 'g') LIKE '%' || $3::text))
   ORDER BY h.buyer_name COLLATE "C", t.short_code COLLATE "C"
   LIMIT 50`;
