import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readDate, readOptionalDate, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import { ITicketRepository } from '../../domain/ports/ticket.repository.port.js';
import type { IETicketPurchase, INewTicket, ITicketRecord, ITicketTokenRotation } from '../../domain/tickets.types.js';
import {
  EXISTING_CODES,
  INSERT_TICKETS,
  PURCHASE_BY_TOKEN_HASH,
  ROTATE_TOKENS,
  TICKETS_OF_HOLD,
} from './ticket.sql.js';

/**
 * `ticket` rows by raw SQL through the transaction host (as `event-report.typeorm-queries.ts`): the table has no
 * audit columns (`schema.sql:987-996`), so it cannot extend BaseEntity (BRIEF-142 §4).
 */
@Injectable()
export class TicketTypeormRepository implements ITicketRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async existingCodes(eventId: string, codes: string[]): Promise<string[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(EXISTING_CODES, [eventId, codes]);
    return rows.map((row) => readText(row.short_code));
  }

  public async insertTickets(tickets: INewTicket[]): Promise<void> {
    await this.txHost.tx.query(INSERT_TICKETS, [
      tickets.map((ticket) => ticket.id),
      tickets.map((ticket) => ticket.eventId),
      tickets.map((ticket) => ticket.holdId),
      tickets.map((ticket) => ticket.shortCode),
      tickets.map((ticket) => ticket.codeHash),
    ]);
  }

  public async ticketsOfHold(holdId: string): Promise<ITicketRecord[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(TICKETS_OF_HOLD, [holdId]);
    return rows.map((row) => this.toTicket(row));
  }

  public async rotateTokens(rotations: ITicketTokenRotation[]): Promise<void> {
    await this.txHost.tx.query(ROTATE_TOKENS, [
      rotations.map((rotation) => rotation.ticketId),
      rotations.map((rotation) => rotation.codeHash),
    ]);
  }

  public async findPurchaseByTokenHash(codeHash: string): Promise<IETicketPurchase | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(PURCHASE_BY_TOKEN_HASH, [codeHash]);
    const row = rows[0];
    if (!row) return null;
    return this.toPurchase(row, await this.ticketsOfHold(readText(row.hold_id)));
  }

  private toTicket(row: Record<string, unknown>): ITicketRecord {
    return {
      id: readText(row.id),
      shortCode: readText(row.short_code),
      checkedInAt: readOptionalDate(row.checked_in_at),
    };
  }

  private toPurchase(row: Record<string, unknown>, tickets: ITicketRecord[]): IETicketPurchase {
    return {
      eventId: readText(row.event_id),
      title: readText(row.title),
      startsAt: readDate(row.starts_at),
      endsAt: readDate(row.ends_at),
      posterKey: readOptionalText(row.poster_key),
      buyerName: readText(row.buyer_name),
      tickets,
    };
  }
}
