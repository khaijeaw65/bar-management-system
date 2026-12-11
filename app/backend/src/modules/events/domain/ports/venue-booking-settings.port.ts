import type { IBookingSettings } from '../events.types.js';

/**
 * The venue module's booking settings and business-day cut-off, as events needs them (P-8, P-9).
 * Bound to VenueSettingsService through VenueBookingSettingsAdapter in events.module.ts.
 */
export abstract class IVenueBookingSettings {
  public abstract bookingSettings(): Promise<IBookingSettings>;
  /** Joins the caller's transaction (the venue-profile save). */
  public abstract updateBookingSettings(settings: IBookingSettings): Promise<void>;
  /** The business-day cut-off in force, `HH:MM`. */
  public abstract businessDayCutoff(): Promise<string>;
}
