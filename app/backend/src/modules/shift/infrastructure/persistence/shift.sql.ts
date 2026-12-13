// Raw reads for the shift repository. Writes go through the entities (save(), NEST-50).

// window_start (P-3): the latest close at or before this open, else the open itself — contiguous windows.
const SHIFT_SELECT = `
  SELECT
    s.id,
    to_char(s.business_date, 'YYYY-MM-DD') AS business_date,
    COALESCE(
      (SELECT max(prev.closed_at) FROM shift prev WHERE prev.id <> s.id AND prev.closed_at <= s.opened_at),
      s.opened_at
    ) AS window_start,
    s.opened_at,
    opener.display_name AS opened_by_name,
    s.closed_at,
    closer.display_name AS closed_by_name,
    s.reviewed_at,
    reviewer.display_name AS reviewed_by_name,
    s.note,
    s.total_transfer_verified,
    s.total_transfer_manual,
    s.total_cash,
    s.manual_count,
    s.manual_unchecked,
    s.open_tab_count
  FROM shift s
  JOIN staff_user opener ON opener.id = s.opened_by
  LEFT JOIN staff_user closer ON closer.id = s.closed_by
  LEFT JOIN staff_user reviewer ON reviewer.id = s.reviewed_by
`;

export const SHIFT_BY_ID = `${SHIFT_SELECT} WHERE s.id = $1`;

export const SHIFT_OPEN = `${SHIFT_SELECT} WHERE s.closed_at IS NULL`;

// The 92-day range is the real bound; the cap only keeps the read finite (NEST-44, NEST-53).
export const SHIFT_LIST_LIMIT = 500;

export const SHIFTS_BY_BUSINESS_DATE = `
  ${SHIFT_SELECT}
  WHERE s.business_date >= $1::date AND s.business_date <= $2::date
  ORDER BY s.opened_at DESC, s.id DESC
  LIMIT ${SHIFT_LIST_LIMIT}
`;

export const LOCK_OPEN_SHIFT = `SELECT id FROM shift WHERE closed_at IS NULL FOR UPDATE`;

export const LOCK_SHIFT = `SELECT id FROM shift WHERE id = $1 FOR UPDATE`;

const LIVE_CHECK_SELECT = `
  SELECT k.id, k.payment_id, checker.display_name AS checked_by_name, k.checked_at, k.note
  FROM shift_payment_check k
  JOIN staff_user checker ON checker.id = k.checked_by
  WHERE k.shift_id = $1 AND k.deleted_at IS NULL
`;

export const LIVE_CHECKS = `${LIVE_CHECK_SELECT} ORDER BY k.checked_at ASC, k.id ASC`;

export const LIVE_CHECK_OF_PAYMENT = `${LIVE_CHECK_SELECT} AND k.payment_id = $2`;
