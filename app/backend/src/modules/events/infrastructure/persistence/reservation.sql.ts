// P-6: one statement over the ascending date list; a function scan over unnest keeps the array order,
// so every transaction takes its date locks in the same order (no deadlock between two windows).
export const LOCK_RESERVATION_NIGHTS = `
  SELECT count(pg_advisory_xact_lock(hashtextextended('reservation-night:' || night, 0))) AS locked
    FROM unnest($1::text[]) AS night`;

export const RESERVATION_LIST_LIMIT = 500;

// P-5 windows: a seat booking holds [starts, COALESCE(release, starts)], a whole bar [starts, ends].
const BOOKING_WINDOW = `tstzrange(r.starts_at,
    CASE WHEN r.scope = 'whole_bar' THEN r.ends_at ELSE COALESCE(r.release_at, r.starts_at) END, '[]')`;

const BLOCKING = `r.status IN ('booked', 'arrived')`;

/** One reservation with its seats (`sort_order, label`, P-10a); callers append the WHERE / ORDER tail. */
export const RESERVATION_SELECT = `
  SELECT r.id, r.scope, r.source, r.status, r.starts_at, r.release_at, r.ends_at, r.guest_name, r.guest_phone,
         r.headcount, r.note, r.visit_id, r.created_at, r.updated_at,
         d.status AS deposit_status, d.amount::text AS deposit_amount,
         f.status AS fee_status, f.amount::text AS fee_amount,
         COALESCE((SELECT json_agg(json_build_object('id', s.id, 'label', s.label) ORDER BY s.sort_order, s.label)
                     FROM reservation_seat rs
                     JOIN table_seat s ON s.id = rs.table_seat_id
                    WHERE rs.reservation_id = r.id), '[]'::json) AS seats
    FROM reservation r
    LEFT JOIN reservation_payment d ON d.reservation_id = r.id AND d.kind = 'deposit'
    LEFT JOIN reservation_payment f ON f.reservation_id = r.id AND f.kind = 'fee'`;

export const LOCK_RESERVATION = `
  SELECT r.id, r.scope, r.status, r.starts_at, r.release_at, r.ends_at, r.guest_name, r.headcount,
         ARRAY(SELECT rs.table_seat_id::text FROM reservation_seat rs WHERE rs.reservation_id = r.id) AS seat_ids
    FROM reservation r
   WHERE r.id = $1
     FOR UPDATE OF r`;

export const FIND_SEATS = `SELECT id, label, is_active FROM table_seat WHERE id = ANY($1::uuid[])`;

export const WHOLE_BAR_BLOCKS = `
  SELECT EXISTS (
    SELECT 1 FROM reservation r
     WHERE r.scope = 'whole_bar' AND ${BLOCKING}
       AND ${BOOKING_WINDOW} && tstzrange($1, $2, '[]')
  ) AS conflict`;

// Bounded by the whole-bar window (≤ 24 h, P-2); the limit only guards the read (NEST-53).
export const FIND_OVERLAPPING = `
  SELECT r.id, r.guest_name, r.starts_at,
         ARRAY(SELECT s.label FROM reservation_seat rs JOIN table_seat s ON s.id = rs.table_seat_id
                WHERE rs.reservation_id = r.id ORDER BY s.sort_order, s.label) AS seats
    FROM reservation r
   WHERE ${BLOCKING}
     AND ($3::uuid IS NULL OR r.id <> $3::uuid)
     AND ${BOOKING_WINDOW} && tstzrange($1, $2, '[]')
   ORDER BY r.starts_at, r.id
   LIMIT ${RESERVATION_LIST_LIMIT}`;

// Same ranges as the PS4 check from the event side (event.sql.ts WHOLE_BAR_OVERLAP): event [), whole bar [].
export const PUBLISHED_TICKETED_EVENT_BLOCKS = `
  SELECT EXISTS (
    SELECT 1 FROM event e
     WHERE e.kind = 'ticketed' AND e.status = 'published'
       AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange($1, $2, '[]')
  ) AS conflict`;

// I-3 / BRIEF-101 P-7: phones past their purge date, a batch at a time (idx_reservation_purge).
export const PHONES_DUE_FOR_PURGE = `
  SELECT id FROM reservation
   WHERE guest_phone IS NOT NULL AND phone_purge_at < now()
   ORDER BY id
   LIMIT $1`;

/** BRIEF-105 P-3: unlocked read of booking status + payment row before EasySlip call. */
export const FIND_PAYMENT_FOR_PAY = `
  SELECT r.status AS reservation_status,
         p.id, p.reservation_id, p.kind, p.amount::text AS amount, p.method, p.status,
         p.qr_payload, p.slip_trans_ref, p.confirmed_via, p.paid_at, p.resolved_by, p.resolved_note
    FROM reservation r
    LEFT JOIN reservation_payment p ON p.reservation_id = r.id AND p.kind = $2
   WHERE r.id = $1`;

/** BRIEF-105 P-2…P-5: row lock after the reservation row lock (TX-2). */
export const LOCK_RESERVATION_PAYMENT = `
  SELECT id, reservation_id, kind, amount::text AS amount, method, status,
         qr_payload, slip_trans_ref, confirmed_via, paid_at, resolved_by, resolved_note
    FROM reservation_payment
   WHERE reservation_id = $1 AND kind = $2
     FOR UPDATE`;
