// P-6: one statement over the ascending date list; a function scan over unnest keeps the array order,
// so every transaction takes its date locks in the same order (no deadlock between two windows).
export const LOCK_RESERVATION_NIGHTS = `
  SELECT count(pg_advisory_xact_lock(hashtextextended('reservation-night:' || night, 0))) AS locked
    FROM unnest($1::text[]) AS night`;
