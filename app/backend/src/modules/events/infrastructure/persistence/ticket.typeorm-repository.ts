import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readDate, readOptionalDate, readOptionalInt, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import { ITicketRepository } from '../../domain/ports/ticket.repository.port.js';
import type {
  IDoorTicket,
  IETicketPurchase,
  INewTicket,
  IOtherEvent,
  ITicketCheckInRecord,
  ITicketCounts,
  ITicketRecord,
  ITicketSearchFilter,
  ITicketSearchRow,
  ITicketTokenRotation,
} from '../../domain/tickets.types.js';
import {
  CHECK_IN,
  CHECK_IN_RECORD,
  DOOR_SUMMARY,
  DOOR_TICKET,
  EXISTING_CODES,
  IN_DOOR_WINDOW,
  INSERT_TICKETS,
  OTHER_EVENT_OF_CODE,
  PURCHASE_BY_TOKEN_HASH,
  ROTATE_TOKENS,
  SEARCH_TICKETS,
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

  public async findDoorTicket(eventId: string, shortCode: string): Promise<IDoorTicket | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(DOOR_TICKET, [eventId, shortCode]);
    return rows[0] ? this.toDoorTicket(rows[0]) : null;
  }

  public async findOtherEvent(eventId: string, shortCode: string): Promise<IOtherEvent | null> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(OTHER_EVENT_OF_CODE, [eventId, shortCode]);
    const row = rows[0];
    return row ? { title: readText(row.title), startsAt: readDate(row.starts_at) } : null;
  }

  public async markCheckedIn(ticketId: string, staffId: string): Promise<Date | null> {
    // node-postgres via TypeORM answers UPDATE ... RETURNING as [rows, affectedCount].
    const [rows]: [Array<Record<string, unknown>>, number] = await this.txHost.tx.query(CHECK_IN, [ticketId, staffId]);
    return rows[0] ? readDate(rows[0].checked_in_at) : null;
  }

  public async findCheckIn(ticketId: string): Promise<ITicketCheckInRecord> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(CHECK_IN_RECORD, [ticketId]);
    const row = rows[0];
    if (!row) throw new Error(`ticket ${ticketId} is missing after its check-in`);
    return { checkedInAt: readDate(row.checked_in_at), checkedInByName: readOptionalText(row.display_name) };
  }

  public async isWithinDoorWindow(eventId: string): Promise<boolean> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(IN_DOOR_WINDOW, [eventId]);
    return rows[0]?.found === true;
  }

  public async doorSummary(eventId: string): Promise<ITicketCounts> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(DOOR_SUMMARY, [eventId]);
    const row = rows[0];
    if (!row) throw new Error('count(*) answered no row');
    return { sold: this.readInt(row.sold), checkedIn: this.readInt(row.checked_in) };
  }

  public async search(filter: ITicketSearchFilter): Promise<ITicketSearchRow[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(SEARCH_TICKETS, [
      filter.eventId,
      filter.namePattern,
      filter.phoneDigits,
    ]);
    return rows.map((row) => this.toSearchRow(row));
  }

  private toDoorTicket(row: Record<string, unknown>): IDoorTicket {
    return {
      id: readText(row.id),
      holdId: readText(row.hold_id),
      shortCode: readText(row.short_code),
      buyerName: readText(row.buyer_name),
      holdQty: this.readInt(row.qty),
    };
  }

  private toSearchRow(row: Record<string, unknown>): ITicketSearchRow {
    return {
      shortCode: readText(row.short_code),
      buyerName: readText(row.buyer_name),
      phoneLast4: readOptionalText(row.phone_last4),
      checkedInAt: readOptionalDate(row.checked_in_at),
    };
  }

  private readInt(value: unknown): number {
    const parsed = readOptionalInt(value);
    if (parsed === null) throw new Error('row is missing an integer');
    return parsed;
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
