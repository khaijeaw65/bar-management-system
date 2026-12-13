// Business day of a timestamp, as stock-cost.sql.ts reads it (BRIEF-149 P-3): the venue's current cut-off, so a
// cut-off change re-dates history (accepted). Before a venue row exists, the column default 06:00 applies
// (as reports.typeorm-queries.ts DEFAULT_CUTOFF).
export const CUTOFF_CTE = `rules AS (
    SELECT COALESCE((SELECT business_day_cutoff FROM venue ORDER BY created_at LIMIT 1), TIME '06:00:00') AS cutoff
  )`;

/** The business day (`date`) of a timestamptz column; the query joins `rules`. */
export function businessDayOf(column: string): string {
  return `((${column} AT TIME ZONE 'Asia/Bangkok') - rules.cutoff)::date`;
}

/**
 * Business days $1…$2 as a raw range on the column (P-9): from the start of day $1 up to the start of the day after
 * $2, so the filter needs no business-day expression per row.
 */
export function inBusinessDays(column: string): string {
  return `${column} >= ($1::date + rules.cutoff) AT TIME ZONE 'Asia/Bangkok'
     AND ${column} < ($2::date + 1 + rules.cutoff) AT TIME ZONE 'Asia/Bangkok'`;
}
