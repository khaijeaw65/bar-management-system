import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { EventKindSchema, VenueHoursSchema, VenueSocialsSchema } from '@bar/contracts';
import {
  readDate,
  readOptionalDate,
  readOptionalInt,
  readOptionalText,
  readText,
} from '../../../../common/persistence/row-values.js';
import type { IEventWindow, IPublicEventRow, IPublicPhotoRow, IPublicVenueRow } from '../../domain/events.types.js';
import { IPublicEventsReader } from '../../domain/ports/public-events.reader.port.js';
import { heldCount, readInt, soldCount, toTicketCounts } from './event.sql.js';

const VENUE_SQL = `
  SELECT name, tagline, about_text, cover_photo_key, address, map_url, phone, line_oa_url, email,
         socials, hours, getting_here_note, privacy_notice
    FROM venue_profile ORDER BY created_at LIMIT 1`;

const PHOTOS_SQL = `
  SELECT id, photo_key FROM venue_photo WHERE deleted_at IS NULL ORDER BY sort_order, id LIMIT 8`;

// DR-066 (BRIEF-141 P-8): the sale columns and seat counts ride along; no lock — the hold is the seat check.
const EVENTS_SQL = `
  SELECT e.id, e.kind, c.name AS category_name, e.title, e.poster_key, e.description,
         e.starts_at, e.ends_at, e.performer,
         e.ticket_price, e.early_bird_price, e.early_bird_until, e.capacity, e.max_per_order, e.max_per_phone,
         ${soldCount('e.id')} AS sold, ${heldCount('e.id')} AS held
    FROM event e
    LEFT JOIN event_category c ON c.id = e.category_id
   WHERE e.status = 'published' AND e.kind IN ('ticketed', 'open') AND e.ends_at > $1
   ORDER BY e.starts_at, e.id
   LIMIT $2`;

// Bounded by the month window; I-1 allows one confirmed whole-bar booking at a time, so 1000 is never reached.
const WHOLE_BAR_SQL = `
  SELECT starts_at FROM reservation
   WHERE scope = 'whole_bar' AND status IN ('booked', 'arrived') AND starts_at >= $1 AND starts_at < $2
   ORDER BY starts_at
   LIMIT 1000`;

@Injectable()
export class PublicEventsQuery implements IPublicEventsReader {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async venue(): Promise<IPublicVenueRow | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(VENUE_SQL);
    return rows[0] ? this.toVenue(rows[0]) : null;
  }

  public async activePhotos(): Promise<IPublicPhotoRow[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(PHOTOS_SQL);
    return rows.map((row) => ({ id: readText(row.id), photoKey: readText(row.photo_key) }));
  }

  public async upcomingEvents(now: Date, limit: number): Promise<IPublicEventRow[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(EVENTS_SQL, [now, limit]);
    return rows.map((row) => this.toEvent(row));
  }

  public async wholeBarStarts(window: IEventWindow): Promise<Date[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(WHOLE_BAR_SQL, [
      window.startsAt,
      window.endsAt,
    ]);
    return rows.map((row) => readDate(row.starts_at));
  }

  private toVenue(row: Record<string, unknown>): IPublicVenueRow {
    return {
      name: readText(row.name),
      tagline: readOptionalText(row.tagline),
      aboutText: readOptionalText(row.about_text),
      coverPhotoKey: readOptionalText(row.cover_photo_key),
      address: readOptionalText(row.address),
      mapUrl: readOptionalText(row.map_url),
      phone: readOptionalText(row.phone),
      lineOaUrl: readOptionalText(row.line_oa_url),
      email: readOptionalText(row.email),
      socials: VenueSocialsSchema.nullable().parse(row.socials),
      hours: VenueHoursSchema.nullable().parse(row.hours),
      gettingHereNote: readOptionalText(row.getting_here_note),
      privacyNotice: readOptionalText(row.privacy_notice),
    };
  }

  private toEvent(row: Record<string, unknown>): IPublicEventRow {
    return {
      id: readText(row.id),
      kind: EventKindSchema.parse(row.kind),
      categoryName: readOptionalText(row.category_name),
      title: readText(row.title),
      posterKey: readOptionalText(row.poster_key),
      description: readOptionalText(row.description),
      startsAt: readDate(row.starts_at),
      endsAt: readDate(row.ends_at),
      performer: readOptionalText(row.performer),
      ticketPrice: readOptionalText(row.ticket_price),
      earlyBirdPrice: readOptionalText(row.early_bird_price),
      earlyBirdUntil: readOptionalDate(row.early_bird_until),
      capacity: readOptionalInt(row.capacity),
      maxPerOrder: readInt(row.max_per_order),
      maxPerPhone: readInt(row.max_per_phone),
      ticketCounts: toTicketCounts(row),
    };
  }
}
