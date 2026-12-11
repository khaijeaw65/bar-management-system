import type { IEventWindow, IPublicEventRow, IPublicPhotoRow, IPublicVenueRow } from '../events.types.js';

/** Session-less reads for the public page (P-7): raw SQL with explicit column lists, no entity serialised. */
export abstract class IPublicEventsReader {
  public abstract venue(): Promise<IPublicVenueRow | null>;
  public abstract activePhotos(): Promise<IPublicPhotoRow[]>;
  /** Published `ticketed` / `open` events that have not ended at `now`, soonest first, at most `limit`. */
  public abstract upcomingEvents(now: Date, limit: number): Promise<IPublicEventRow[]>;
  /** Start times of `booked` / `arrived` whole-bar bookings starting inside the window. */
  public abstract wholeBarStarts(window: IEventWindow): Promise<Date[]>;
}
