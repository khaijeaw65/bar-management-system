import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, type Repository } from 'typeorm';
import type {
  IBookingWindow,
  ILockedReservation,
  INewReservation,
  INewReservationRequest,
  IOverlapQuery,
  IOverlappingReservation,
  IReservationFields,
  IReservationRange,
  IReservationRecord,
  IReservationUpdate,
  ISeatConfirmation,
  ISeatState,
} from '../../domain/reservations.types.js';
import { IReservationRepository } from '../../domain/ports/reservation.repository.port.js';
import { ReservationSeatEntity } from './reservation-seat.entity.js';
import { ReservationEntity } from './reservation.entity.js';
import { toLockedReservation, toOverlappingReservation, toReservationRecord, toSeatState } from './reservation.rows.js';
import {
  FIND_OVERLAPPING,
  FIND_SEATS,
  LOCK_RESERVATION,
  PHONES_DUE_FOR_PURGE,
  PUBLISHED_TICKETED_EVENT_BLOCKS,
  RESERVATION_LIST_LIMIT,
  RESERVATION_SELECT,
  WHOLE_BAR_BLOCKS,
} from './reservation.sql.js';

@Injectable()
export class ReservationTypeormRepository implements IReservationRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async list(range: IReservationRange): Promise<IReservationRecord[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(
      `${RESERVATION_SELECT} WHERE r.starts_at >= $1 AND r.starts_at < $2 ORDER BY r.starts_at, r.id LIMIT $3`,
      [range.from, range.to, RESERVATION_LIST_LIMIT],
    );
    return rows.map((row) => toReservationRecord(row));
  }

  public async findById(id: string): Promise<IReservationRecord | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(`${RESERVATION_SELECT} WHERE r.id = $1`, [id]);
    return rows[0] ? toReservationRecord(rows[0]) : null;
  }

  public async lockById(id: string): Promise<ILockedReservation | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(LOCK_RESERVATION, [id]);
    return rows[0] ? toLockedReservation(rows[0]) : null;
  }

  public async findSeats(ids: string[]): Promise<ISeatState[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(FIND_SEATS, [ids]);
    return rows.map((row) => toSeatState(row));
  }

  public async insert(reservation: INewReservation): Promise<string> {
    const row = this.reservations().create({ scope: reservation.scope, source: 'staff', status: 'booked' });
    this.assign(row, reservation.fields);
    const saved = await this.reservations().save(row);
    await this.insertSeats(saved.id, reservation.tableSeatIds);
    return saved.id;
  }

  public async insertRequest(request: INewReservationRequest): Promise<string> {
    const row = this.reservations().create({ scope: request.scope, source: 'guest', status: 'requested' });
    this.assign(row, request.fields);
    row.consentAt = request.consentAt;
    const saved = await this.reservations().save(row);
    return saved.id;
  }

  public async confirmSeats(confirmation: ISeatConfirmation): Promise<void> {
    const row = await this.reservations().findOneOrFail({ where: { id: confirmation.id } });
    row.status = 'booked';
    row.releaseAt = confirmation.releaseAt;
    await this.reservations().save(row);
    await this.insertSeats(confirmation.id, confirmation.tableSeatIds);
  }

  public async markBookedWholeBar(id: string): Promise<void> {
    await this.setStatus(id, 'booked');
  }

  public async markDeclined(id: string): Promise<void> {
    await this.setStatus(id, 'declined');
  }

  public async update(change: IReservationUpdate): Promise<void> {
    const row = await this.reservations().findOneOrFail({ where: { id: change.id } });
    this.assign(row, change.fields);
    await this.reservations().save(row);
    if (change.tableSeatIds === null) return;
    // A join table, not an audited entity: the seat set is replaced outright (P-10).
    await this.seats().delete({ reservationId: change.id });
    await this.insertSeats(change.id, change.tableSeatIds);
  }

  public async saveReleaseAt(id: string, releaseAt: Date): Promise<void> {
    const row = await this.reservations().findOneOrFail({ where: { id } });
    row.releaseAt = releaseAt;
    await this.reservations().save(row);
  }

  public async markCancelled(id: string): Promise<void> {
    await this.setStatus(id, 'cancelled');
  }

  public async markArrived(id: string, visitId: string): Promise<void> {
    const row = await this.reservations().findOneOrFail({ where: { id } });
    row.status = 'arrived';
    row.visitId = visitId;
    await this.reservations().save(row);
  }

  public async overlapsWholeBar(window: IBookingWindow): Promise<boolean> {
    return await this.exists(WHOLE_BAR_BLOCKS, window);
  }

  public async findOverlapping(query: IOverlapQuery): Promise<IOverlappingReservation[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(FIND_OVERLAPPING, [
      query.window.startsAt,
      query.window.endsAt,
      query.excludeId,
    ]);
    return rows.map((row) => toOverlappingReservation(row));
  }

  public async overlapsPublishedTicketedEvent(window: IBookingWindow): Promise<boolean> {
    return await this.exists(PUBLISHED_TICKETED_EVENT_BLOCKS, window);
  }

  public async findPhonesDueForPurge(limit: number): Promise<string[]> {
    const rows: Array<{ id: string }> = await this.txHost.tx.query(PHONES_DUE_FOR_PURGE, [limit]);
    return rows.map((row) => row.id);
  }

  /** `save()` so AuditSubscriber sees the change (NEST-50, NEST-51); with no CLS user `updated_by` stays. */
  public async clearPhones(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const rows = await this.reservations().findBy({ id: In(ids) });
    for (const row of rows) row.guestPhone = null;
    await this.reservations().save(rows);
    return rows.length;
  }

  private async setStatus(id: string, status: string): Promise<void> {
    const row = await this.reservations().findOneOrFail({ where: { id } });
    row.status = status;
    await this.reservations().save(row);
  }

  private async exists(sql: string, window: IBookingWindow): Promise<boolean> {
    const rows: Array<{ conflict: boolean }> = await this.txHost.tx.query(sql, [window.startsAt, window.endsAt]);
    return rows[0]?.conflict === true;
  }

  private async insertSeats(reservationId: string, tableSeatIds: string[]): Promise<void> {
    if (tableSeatIds.length === 0) return;
    await this.seats().insert(tableSeatIds.map((tableSeatId) => ({ reservationId, tableSeatId })));
  }

  private reservations(): Repository<ReservationEntity> {
    return this.txHost.tx.getRepository(ReservationEntity);
  }

  private seats(): Repository<ReservationSeatEntity> {
    return this.txHost.tx.getRepository(ReservationSeatEntity);
  }

  private assign(row: ReservationEntity, fields: IReservationFields): void {
    row.startsAt = fields.startsAt;
    row.releaseAt = fields.releaseAt;
    row.endsAt = fields.endsAt;
    row.guestName = fields.guestName;
    row.guestPhone = fields.guestPhone;
    row.headcount = fields.headcount;
    row.note = fields.note;
    row.phonePurgeAt = fields.phonePurgeAt;
  }
}
