/** The venue values loss work needs, read by inventory's own SQL — no VenueModule import (BRIEF-094 P-13). */
export interface IVenueLossRules {
  lossThresholdPct: string;
  /** venue.business_day_cutoff as stored, HH:MM:SS. */
  businessDayCutoff: string;
}
