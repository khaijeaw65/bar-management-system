import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { In, type Repository } from 'typeorm';
import { readOptionalInt } from '../../../../common/persistence/row-values.js';
import { ITicketHoldRepository } from '../../domain/ports/ticket-hold.repository.port.js';
import type { INewTicketHold, IPhoneUseQuery, ITicketHold } from '../../domain/tickets.types.js';
import { TicketHoldEntity } from './ticket-hold.entity.js';
import { HOLD_PHONES_DUE_FOR_PURGE, PHONE_USE } from './ticket.sql.js';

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
