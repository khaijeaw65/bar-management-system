import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { TicketHoldSchema } from '@bar/contracts';
import { In, type Repository } from 'typeorm';
import { readOptionalInt, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import { ITicketHoldRepository } from '../../domain/ports/ticket-hold.repository.port.js';
import type {
  IHoldPaidRecord,
  IHoldSlipRecord,
  ILockedSlipHold,
  INewTicketHold,
  IPhoneUseQuery,
  ISlipHold,
  ITicketHold,
} from '../../domain/tickets.types.js';
import { readInt } from './event.sql.js';
import { TicketHoldEntity } from './ticket-hold.entity.js';
import { HOLD_PHONES_DUE_FOR_PURGE, LOCK_SLIP_HOLD, PHONE_USE, SLIP_HOLD } from './ticket.sql.js';

@Injectable()
export class TicketHoldTypeormRepository implements ITicketHoldRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async phoneUse(query: IPhoneUseQuery): Promise<number> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(PHONE_USE, [
      query.eventId,
      query.buyerPhone,
      query.now,
    ]);
    const used = readOptionalInt(rows[0]?.used);
    if (used === null) throw new Error('phone use count missing');
    return used;
  }

  /** `save()` so AuditSubscriber sets the audit columns (a public buyer leaves `created_by` NULL). */
  public async insert(hold: INewTicketHold): Promise<ITicketHold> {
    const saved = await this.holds().save(this.toEntity(hold));
    return this.toHold(saved);
  }

  public async findPhonesDueForPurge(limit: number): Promise<string[]> {
    const rows: Array<{ id: string }> = await this.txHost.tx.query(HOLD_PHONES_DUE_FOR_PURGE, [limit]);
    return rows.map((row) => row.id);
  }

  /** `save()` so AuditSubscriber sees the change (NEST-50, NEST-51). */
  public async clearPhones(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const rows = await this.holds().findBy({ id: In(ids) });
    for (const row of rows) row.buyerPhone = null;
    await this.holds().save(rows);
    return rows.length;
  }

  public async findSlipHold(id: string): Promise<ISlipHold | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(SLIP_HOLD, [id]);
    return rows[0] ? this.toSlipHold(rows[0]) : null;
  }

  public async lockHold(id: string): Promise<ILockedSlipHold | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(LOCK_SLIP_HOLD, [id]);
    const row = rows[0];
    if (!row) return null;
    return this.toLockedHold(row);
  }

  /** `save()` on the row this transaction already locked, so AuditSubscriber sets `updated_by` (NEST-50). */
  public async savePaid(record: IHoldPaidRecord): Promise<void> {
    const row = await this.holds().findOneByOrFail({ id: record.holdId });
    row.status = 'paid';
    row.slipTransRef = record.slipTransRef;
    row.slipAmount = record.slipAmount;
    row.paidAt = record.paidAt;
    await this.holds().save(row);
  }

  /** P-3.4: the slip is recorded on the hold it could not pay; `paid_at` stays NULL. */
  public async saveRejected(record: IHoldSlipRecord): Promise<void> {
    const row = await this.holds().findOneByOrFail({ id: record.holdId });
    row.status = 'rejected';
    row.slipTransRef = record.slipTransRef;
    row.slipAmount = record.slipAmount;
    await this.holds().save(row);
  }

  private holds(): Repository<TicketHoldEntity> {
    return this.txHost.tx.getRepository(TicketHoldEntity);
  }

  private toEntity(hold: INewTicketHold): TicketHoldEntity {
    const row = new TicketHoldEntity();
    row.eventId = hold.eventId;
    row.buyerName = hold.buyerName;
    row.buyerPhone = hold.buyerPhone;
    row.consentAt = hold.consentAt;
    row.qty = hold.qty;
    row.unitPrice = hold.unitPrice;
    row.amount = hold.amount;
    row.qrPayload = hold.qrPayload;
    row.expiresAt = hold.expiresAt;
    row.status = 'held';
    row.slipTransRef = null;
    row.slipAmount = null;
    row.paidAt = null;
    row.phonePurgeAt = hold.phonePurgeAt;
    return row;
  }

  private toSlipHold(row: Record<string, unknown>): ISlipHold {
    return {
      id: readText(row.id),
      eventId: readText(row.event_id),
      qty: readInt(row.qty),
      amount: readText(row.amount),
      status: TicketHoldSchema.shape.status.parse(row.status),
      slipTransRef: readOptionalText(row.slip_trans_ref),
    };
  }

  private toLockedHold(row: Record<string, unknown>): ILockedSlipHold {
    const hold = this.toSlipHold(row);
    return {
      id: hold.id,
      eventId: hold.eventId,
      qty: hold.qty,
      amount: hold.amount,
      status: hold.status,
      slipTransRef: hold.slipTransRef,
      isExpired: this.readFlag(row.is_expired),
      isCountedAsHeld: this.readFlag(row.in_held_count),
    };
  }

  private readFlag(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new Error('row is missing a boolean');
    return value;
  }

  private toHold(row: TicketHoldEntity): ITicketHold {
    return {
      id: row.id,
      eventId: row.eventId,
      qty: row.qty,
      unitPrice: row.unitPrice,
      amount: row.amount,
      qrPayload: row.qrPayload,
      expiresAt: row.expiresAt,
      status: row.status,
    };
  }
}
