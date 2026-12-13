import type { EventKind, EventStatus, VenueHours, VenueSocials } from '@bar/contracts';

/** Domain shapes for events E① (BRIEF-093). Money stays a NUMERIC string end to end. */

export interface IEventCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface IEventCategoryPatch {
  name?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface IEventRecord extends IEventSaleFields {
  id: string;
  kind: EventKind;
  categoryId: string | null;
  categoryName: string | null;
  title: string;
  posterKey: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  performer: string | null;
  performerFee: string | null;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** Tickets issued, and seats in unexpired `held` holds — what capacity is checked against (BRIEF-140 P-4). */
export interface ITicketCounts {
  sold: number;
  held: number;
}

/** An event as GET /events shows it: the row plus its ticket counts. */
export interface IEventView extends IEventRecord {
  ticketCounts: ITicketCounts;
}

/** The ticket-sale settings of a ticketed event (BRIEF-140 P-4); all null / unused on an `open` event. */
export interface IEventSaleFields {
  ticketPrice: string | null;
  earlyBirdPrice: string | null;
  earlyBirdUntil: Date | null;
  capacity: number | null;
  maxPerOrder: number;
  maxPerPhone: number;
}

/** The writable fields of an event row (P-5), already checked. */
export interface IEventFields extends IEventSaleFields {
  kind: 'ticketed' | 'open';
  categoryId: string | null;
  title: string;
  posterKey: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  performer: string | null;
  performerFee: string | null;
}

/** The private event a confirmed whole bar shows as on the calendar (BRIEF-103 P-4). */
export interface INewPrivateEvent {
  reservationId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
}

export interface IEventWindow {
  startsAt: Date;
  endsAt: Date;
}

/** What the PS4 check needs: the kind decides whether it applies, the window what it overlaps. */
export interface IScheduledEvent extends IEventWindow {
  kind: EventKind;
}

/** An upload copied out of `tmp/` into its own folder, before the DB write (P-10). */
export interface IAttachedPhoto {
  key: string;
  tmpKey: string;
}

/** Where an attached photo is copied: the cover, the gallery, or one event's poster. */
export type PhotoFolder = 'venue/cover' | 'venue/gallery' | `events/${string}`;

/** The single venue_profile row (R21); socials / hours are stored as JSONB. */
export interface IVenueProfileFields {
  name: string;
  tagline: string | null;
  aboutText: string | null;
  coverPhotoKey: string | null;
  address: string | null;
  mapUrl: string | null;
  phone: string | null;
  lineOaUrl: string | null;
  email: string | null;
  socials: VenueSocials | null;
  hours: VenueHours | null;
  gettingHereNote: string | null;
  privacyNotice: string | null;
}

export interface IVenueProfile extends IVenueProfileFields {
  id: string;
}

export interface IVenuePhoto {
  id: string;
  photoKey: string;
  sortOrder: number;
}

/** Active gallery rows, counted under the profile row lock (P-10, TX-1). */
export interface IGalleryStats {
  activeCount: number;
  maxSortOrder: number;
}

/** What GET /venue-profile is built from. */
export interface IVenueProfileView {
  profile: IVenueProfile;
  gallery: IVenuePhoto[];
  settings: IBookingSettings;
}

/** The venue's booking settings (owned by the venue module, P-9), as the profile form shows them. */
export interface IBookingSettings {
  depositPerHead: string | null;
  bookingShowBeforeMin: number;
  bookingHorizonMonths: number;
}

export interface IPhotoRemoval {
  photoId: string;
  actorId: string;
  removedAt: Date;
}

/** The venue_profile row as the public page reads it (P-7): keys stay server-side for signing. */
export interface IPublicVenueRow {
  name: string;
  tagline: string | null;
  aboutText: string | null;
  coverPhotoKey: string | null;
  address: string | null;
  mapUrl: string | null;
  phone: string | null;
  lineOaUrl: string | null;
  email: string | null;
  socials: VenueSocials | null;
  hours: VenueHours | null;
  gettingHereNote: string | null;
  privacyNotice: string | null;
}

export interface IPublicPhotoRow {
  id: string;
  photoKey: string;
}

/** A public list row: the event, its sale settings and its seat counts (DR-066 — BRIEF-141 P-8). */
export interface IPublicEventRow extends IEventSaleFields {
  id: string;
  kind: EventKind;
  categoryName: string | null;
  title: string;
  posterKey: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  performer: string | null;
  ticketCounts: ITicketCounts;
}

/** One calendar month: its label and the first days that bound it (P-8). */
export interface IMonthRange {
  label: string;
  firstDay: string;
  nextFirstDay: string;
}
