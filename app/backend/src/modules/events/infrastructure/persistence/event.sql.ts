import { EventKindSchema, EventStatusSchema } from '@bar/contracts';
import {
  readDate,
  readOptionalDate,
  readOptionalInt,
  readOptionalText,
  readText,
} from '../../../../common/persistence/row-values.js';
import type { IEventRecord, IEventView, ITicketCounts } from '../../domain/events.types.js';

export const EVENT_LIST_LIMIT = 200;

const EVENT_COLUMNS = `
  e.id, e.kind, e.category_id, c.name AS category_name, e.title, e.poster_key, e.description,
  e.starts_at, e.ends_at, e.performer, e.performer_fee, e.status, e.created_at, e.updated_at,
  e.ticket_price, e.early_bird_price, e.early_bird_until, e.capacity, e.max_per_order, e.max_per_phone`;

const EVENT_FROM = `
    FROM event e
    LEFT JOIN event_category c ON c.id = e.category_id`;

// BRIEF-140 P-4: sold = tickets issued; held = seats in held holds not yet expired (T3: no expiry job).
// Also folded into the public list (DR-066, BRIEF-141 P-8).
export const soldCount = (eventId: string): string => `(SELECT count(*)::int FROM ticket t WHERE t.event_id = ${eventId})`;
export const heldCount = (eventId: string): string =>
  `(SELECT COALESCE(sum(h.qty), 0)::int FROM ticket_hold h
     WHERE h.event_id = ${eventId} AND h.status = 'held' AND h.expires_at > now())`;

/** One event with its category name; callers append the WHERE / ORDER / LIMIT / lock tail. */
export const EVENT_SELECT = `SELECT ${EVENT_COLUMNS} ${EVENT_FROM}`;

/** EVENT_SELECT plus the ticket counts, for reads that take no lock (one statement for the whole list). */
export const EVENT_VIEW_SELECT = `
  SELECT ${EVENT_COLUMNS}, ${soldCount('e.id')} AS tickets_sold, ${heldCount('e.id')} AS tickets_held ${EVENT_FROM}`;

/** The counts alone, read after the event row lock (the lock T② takes before a hold — I-2). */
export const TICKET_COUNTS = `SELECT ${soldCount('$1')} AS sold, ${heldCount('$1')} AS held`;

// The time overlap is the chosen reading of design PS4's "night" (P-17).
export const WHOLE_BAR_OVERLAP = `
  SELECT EXISTS (
    SELECT 1 FROM reservation r
     WHERE r.scope = 'whole_bar'
       AND r.status IN ('booked', 'arrived')
       AND tstzrange(r.starts_at, COALESCE(r.ends_at, r.starts_at), '[]') && tstzrange($1, $2, '[)')
  ) AS conflict`;

export function toEventRecord(row: Record<string, unknown>): IEventRecord {
  return {
    id: readText(row.id),
    kind: EventKindSchema.parse(row.kind),
    categoryId: readOptionalText(row.category_id),
    categoryName: readOptionalText(row.category_name),
    title: readText(row.title),
    posterKey: readOptionalText(row.poster_key),
    description: readOptionalText(row.description),
    startsAt: readDate(row.starts_at),
    endsAt: readDate(row.ends_at),
    performer: readOptionalText(row.performer),
    performerFee: readOptionalText(row.performer_fee),
    status: EventStatusSchema.parse(row.status),
    createdAt: readDate(row.created_at),
    updatedAt: readDate(row.updated_at),
    ticketPrice: readOptionalText(row.ticket_price),
    earlyBirdPrice: readOptionalText(row.early_bird_price),
    earlyBirdUntil: readOptionalDate(row.early_bird_until),
    capacity: readOptionalInt(row.capacity),
    maxPerOrder: readInt(row.max_per_order),
    maxPerPhone: readInt(row.max_per_phone),
  };
}

export function toEventView(row: Record<string, unknown>): IEventView {
  return { ...toEventRecord(row), ticketCounts: { sold: readInt(row.tickets_sold), held: readInt(row.tickets_held) } };
}

export function toTicketCounts(row: Record<string, unknown> | undefined): ITicketCounts {
  return { sold: readInt(row?.sold), held: readInt(row?.held) };
}

/** A NOT NULL INT column or an `::int` count: anything else is a driver fault, never a 0 (CORE-02). */
export function readInt(value: unknown): number {
  const parsed = readOptionalInt(value);
  if (parsed === null) throw new Error('row is missing an integer');
  return parsed;
}
