import { EventKindSchema, EventStatusSchema } from '@bar/contracts';
import { readDate, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import type { IEventRecord } from '../../domain/events.types.js';

export const EVENT_LIST_LIMIT = 200;

/** One event with its category name; callers append the WHERE / ORDER / LIMIT / lock tail. */
export const EVENT_SELECT = `
  SELECT e.id, e.kind, e.category_id, c.name AS category_name, e.title, e.poster_key, e.description,
         e.starts_at, e.ends_at, e.performer, e.performer_fee, e.status, e.created_at, e.updated_at
    FROM event e
    LEFT JOIN event_category c ON c.id = e.category_id`;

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
  };
}
