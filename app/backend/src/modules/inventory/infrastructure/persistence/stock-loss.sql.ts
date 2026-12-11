// BRIEF-094 P-13: read-only venue values; inventory never imports VenueModule (cycle Venue → Order → Inventory).
export const VENUE_LOSS_RULES_SQL = `
  SELECT loss_threshold_pct::text AS "lossThresholdPct",
         business_day_cutoff::text AS "businessDayCutoff"
  FROM venue
  ORDER BY created_at
  LIMIT 1`;
