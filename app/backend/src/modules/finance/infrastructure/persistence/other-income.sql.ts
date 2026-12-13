// Other income (BRIEF-149 P-3, P-5), read from the events and ticketing tables by SQL only: finance imports neither
// module. No buyer_* or guest_* column is read.
import { readText } from '../../../../common/persistence/row-values.js';
import type { IMonthOtherIncome } from '../../domain/pnl.types.js';
import { CUTOFF_CTE, businessDayOf, inBusinessDays } from './business-day.sql.js';

// A forfeited fee is kept and keeps its paid_at. A deposit has no forfeit time, so it is dated by its booking;
// an applied deposit paid a bill (events I-2). A paid ticket stays income even if its event was cancelled later.
export const OTHER_INCOME_SQL = `
  WITH ${CUTOFF_CTE},
  income AS (
    SELECT 'whole_bar_fee' AS kind, p.amount, ${businessDayOf('p.paid_at')} AS day
      FROM reservation_payment p
      CROSS JOIN rules
     WHERE p.kind = 'fee' AND p.status IN ('paid', 'forfeited') AND ${inBusinessDays('p.paid_at')}
    UNION ALL
    SELECT 'forfeited_deposit' AS kind, p.amount, ${businessDayOf('r.starts_at')} AS day
      FROM reservation_payment p
      JOIN reservation r ON r.id = p.reservation_id
      CROSS JOIN rules
     WHERE p.kind = 'deposit' AND p.status = 'forfeited' AND ${inBusinessDays('r.starts_at')}
    UNION ALL
    SELECT 'ticket' AS kind, h.amount, ${businessDayOf('h.paid_at')} AS day
      FROM ticket_hold h
      CROSS JOIN rules
     WHERE h.status = 'paid' AND ${inBusinessDays('h.paid_at')}
  )
  SELECT to_char(day, 'YYYY-MM') AS month, kind, SUM(amount)::text AS amount
    FROM income
   GROUP BY 1, 2
   ORDER BY 1, 2`;

export function toMonthOtherIncome(row: Record<string, unknown>): IMonthOtherIncome {
  return { month: readText(row.month), kind: readKind(row.kind), amount: readText(row.amount) };
}

function readKind(value: unknown): IMonthOtherIncome['kind'] {
  if (value === 'whole_bar_fee' || value === 'forfeited_deposit' || value === 'ticket') return value;
  throw new Error('row has an unknown other-income kind');
}
