import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { EventStatus } from '@bar/contracts';
import type { Repository } from 'typeorm';
import type {
  IEventFields,
  IEventRecord,
  IEventView,
  INewPrivateEvent,
  IEventWindow,
  ITicketCounts,
} from '../../domain/events.types.js';
import { IEventRepository } from '../../domain/ports/event.repository.port.js';
import { EventEntity } from './event.entity.js';
import {
  EVENT_LIST_LIMIT,
  EVENT_SELECT,
  EVENT_VIEW_SELECT,
  TICKET_COUNTS,
  toEventRecord,
  toEventView,
  toTicketCounts,
  WHOLE_BAR_OVERLAP,
} from './event.sql.js';

@Injectable()
export class EventTypeormRepository implements IEventRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async list(status: EventStatus | undefined): Promise<IEventView[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(
      `${EVENT_VIEW_SELECT} WHERE ($1::varchar IS NULL OR e.status = $1) ORDER BY e.starts_at DESC, e.id DESC LIMIT $2`,
      [status ?? null, EVENT_LIST_LIMIT],
    );
    return rows.map((row) => toEventView(row));
  }

  public async findById(id: string): Promise<IEventView | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(`${EVENT_VIEW_SELECT} WHERE e.id = $1`, [
      id,
    ]);
    return rows[0] ? toEventView(rows[0]) : null;
  }

  public async lockById(id: string): Promise<IEventRecord | null> {
    // OF e: the category side of the outer join cannot be locked, and does not need to be.
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(
      `${EVENT_SELECT} WHERE e.id = $1 FOR UPDATE OF e`,
      [id],
    );
    return rows[0] ? toEventRecord(rows[0]) : null;
  }

  public async insert(id: string, fields: IEventFields): Promise<void> {
    const row = this.events().create({ id, status: 'draft' });
    this.assign(row, fields);
    await this.events().save(row);
  }

  public async update(id: string, fields: IEventFields): Promise<void> {
    const row = await this.events().findOneOrFail({ where: { id } });
    this.assign(row, fields);
    await this.events().save(row);
  }

  public async markPublished(id: string): Promise<void> {
    const row = await this.events().findOneOrFail({ where: { id } });
    row.status = 'published';
    await this.events().save(row);
  }

  public async insertPrivate(event: INewPrivateEvent): Promise<string> {
    const row = this.events().create({
      kind: 'private',
      status: 'published',
      title: event.title,
      categoryId: null,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      reservationId: event.reservationId,
    });
    const saved = await this.events().save(row);
    return saved.id;
  }

  public async lockByReservation(reservationId: string): Promise<IEventRecord | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(
      `${EVENT_SELECT} WHERE e.reservation_id = $1 AND e.kind = 'private' FOR UPDATE OF e`,
      [reservationId],
    );
    return rows[0] ? toEventRecord(rows[0]) : null;
  }

  public async moveTimes(id: string, window: IEventWindow): Promise<void> {
    const row = await this.events().findOneOrFail({ where: { id } });
    row.startsAt = window.startsAt;
    row.endsAt = window.endsAt;
    await this.events().save(row);
  }

  public async markCancelled(id: string): Promise<void> {
    const row = await this.events().findOneOrFail({ where: { id } });
    row.status = 'cancelled';
    await this.events().save(row);
  }

  public async overlapsWholeBarBooking(window: IEventWindow): Promise<boolean> {
    const rows: Array<{ conflict: boolean }> = await this.txHost.tx.query(WHOLE_BAR_OVERLAP, [
      window.startsAt,
      window.endsAt,
    ]);
    return rows[0]?.conflict === true;
  }

  public async ticketCounts(eventId: string): Promise<ITicketCounts> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(TICKET_COUNTS, [eventId]);
    return toTicketCounts(rows[0]);
  }

  private events(): Repository<EventEntity> {
    return this.txHost.tx.getRepository(EventEntity);
  }

  private assign(row: EventEntity, fields: IEventFields): void {
    row.kind = fields.kind;
    row.categoryId = fields.categoryId;
    row.title = fields.title;
    row.posterKey = fields.posterKey;
    row.description = fields.description;
    row.startsAt = fields.startsAt;
    row.endsAt = fields.endsAt;
    row.performer = fields.performer;
    row.performerFee = fields.performerFee;
    row.ticketPrice = fields.ticketPrice;
    row.earlyBirdPrice = fields.earlyBirdPrice;
    row.earlyBirdUntil = fields.earlyBirdUntil;
    row.capacity = fields.capacity;
    row.maxPerOrder = fields.maxPerOrder;
    row.maxPerPhone = fields.maxPerPhone;
  }
}
