import { Injectable } from '@nestjs/common';
import type {
  PublicEvent,
  PublicTicketSale,
  PublicVenue,
  WholeBarAvailability,
  WholeBarAvailabilityQuery,
} from '@bar/contracts';
import { businessDate, businessDayStart } from '../../../common/business-date.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import type {
  IEventWindow,
  IMonthRange,
  IPublicEventRow,
  IPublicPhotoRow,
  IPublicVenueRow,
} from '../domain/events.types.js';
import { IPublicEventsReader } from '../domain/ports/public-events.reader.port.js';
import { IVenueBookingSettings } from '../domain/ports/venue-booking-settings.port.js';
import { isBeyondHorizon, monthIndex, monthsAhead } from './booking-horizon.js';
import { EventPhotoService } from './event-photo.service.js';
import { reservationBeyondHorizon } from './reservation-errors.js';
import { seatsAvailable } from './ticket-hold-fields.js';

const PUBLIC_EVENT_LIMIT = 50;

/** The three session-less reads of the public page (P-7, P-8). No staff ids, no keys, no audit fields. */
@Injectable()
export class PublicEventsService {
  public constructor(
    private readonly publicEventsReader: IPublicEventsReader,
    private readonly photoService: EventPhotoService,
    private readonly bookingSettings: IVenueBookingSettings,
    private readonly clock: Clock,
  ) {}

  public async venue(): Promise<PublicVenue> {
    const row = this.requireVenue(await this.publicEventsReader.venue());
    const gallery = await this.publicEventsReader.activePhotos();
    const settings = await this.bookingSettings.bookingSettings();
    return await this.presentVenue(row, gallery, settings.bookingHorizonMonths);
  }

  public async events(): Promise<PublicEvent[]> {
    const rows = await this.publicEventsReader.upcomingEvents(this.clock.now(), PUBLIC_EVENT_LIMIT);
    return await Promise.all(rows.map((row) => this.presentEvent(row)));
  }

  public async wholeBarAvailability(query: WholeBarAvailabilityQuery): Promise<WholeBarAvailability> {
    const cutoff = await this.bookingSettings.businessDayCutoff();
    const range = await this.openMonth(query.month, cutoff);
    const starts = await this.publicEventsReader.wholeBarStarts(this.businessWindow(range, cutoff));
    return this.toAvailability(range, starts, cutoff);
  }

  /** P-8: open when 0 ≤ months from today's business month ≤ booking_horizon_months. */
  private async openMonth(month: string, cutoff: string): Promise<IMonthRange> {
    const today = businessDate(this.clock.now(), cutoff);
    if (monthsAhead(month, today) < 0) throw new DomainException('VALIDATION_ERROR', 'เดือนนี้ผ่านไปแล้ว', 400);
    const { bookingHorizonMonths } = await this.bookingSettings.bookingSettings();
    if (isBeyondHorizon(month, today, bookingHorizonMonths)) throw reservationBeyondHorizon();
    return this.monthRange(monthIndex(month));
  }

  private monthRange(index: number): IMonthRange {
    const label = this.monthLabel(index);
    return { label, firstDay: `${label}-01`, nextFirstDay: `${this.monthLabel(index + 1)}-01` };
  }

  private monthLabel(index: number): string {
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  }

  /** The month's business days: from the cut-off on its first day to the cut-off on the next month's first day. */
  private businessWindow(range: IMonthRange, cutoff: string): IEventWindow {
    return { startsAt: businessDayStart(range.firstDay, cutoff), endsAt: businessDayStart(range.nextFirstDay, cutoff) };
  }

  private toAvailability(range: IMonthRange, starts: Date[], cutoff: string): WholeBarAvailability {
    return { month: range.label, closedDates: [...new Set(starts.map((start) => businessDate(start, cutoff)))].sort() };
  }

  private requireVenue(row: IPublicVenueRow | null): IPublicVenueRow {
    if (!row) throw new DomainException('NOT_FOUND', 'ไม่พบข้อมูลร้าน', 404);
    return row;
  }

  private async presentVenue(row: IPublicVenueRow, gallery: IPublicPhotoRow[], horizon: number): Promise<PublicVenue> {
    return {
      name: row.name,
      tagline: row.tagline,
      aboutText: row.aboutText,
      coverPhotoUrl: await this.photoService.urlFor(row.coverPhotoKey),
      address: row.address,
      mapUrl: row.mapUrl,
      phone: row.phone,
      lineOaUrl: row.lineOaUrl,
      email: row.email,
      socials: row.socials,
      hours: row.hours,
      gettingHereNote: row.gettingHereNote,
      privacyNotice: row.privacyNotice,
      photos: await this.signedPhotos(gallery),
      bookingHorizonMonths: horizon,
    };
  }

  /** A photo that cannot be signed is left out: the public page has nothing to show for it. */
  private async signedPhotos(gallery: IPublicPhotoRow[]): Promise<PublicVenue['photos']> {
    const signed = await Promise.all(gallery.map(async (photo) => ({ id: photo.id, url: await this.photoService.urlFor(photo.photoKey) })));
    return signed.flatMap((photo) => (photo.url === null ? [] : [{ id: photo.id, url: photo.url }]));
  }

  private async presentEvent(row: IPublicEventRow): Promise<PublicEvent> {
    return {
      id: row.id,
      kind: row.kind,
      categoryName: row.categoryName,
      title: row.title,
      posterUrl: await this.photoService.urlFor(row.posterKey),
      description: row.description,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      performer: row.performer,
      sale: this.presentSale(row),
    };
  }

  /** DR-066 A / P-8: null unless the event is ticketed with a price and a capacity (the same rule as a hold). */
  private presentSale(row: IPublicEventRow): PublicTicketSale | null {
    if (row.kind !== 'ticketed' || row.ticketPrice === null || row.capacity === null) return null;
    return {
      price: row.ticketPrice,
      earlyBirdPrice: row.earlyBirdPrice,
      earlyBirdUntil: row.earlyBirdUntil === null ? null : row.earlyBirdUntil.toISOString(),
      maxPerOrder: row.maxPerOrder,
      maxPerPhone: row.maxPerPhone,
      available: seatsAvailable(row.capacity, row.ticketCounts.sold, row.ticketCounts.held),
    };
  }
}
