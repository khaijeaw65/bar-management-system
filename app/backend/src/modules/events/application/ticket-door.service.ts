import { Injectable, Logger } from '@nestjs/common';
import type { TicketCheckInResult, TicketSearchList, TicketSearchQuery, TicketSearchRow } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { ITicketRepository } from '../domain/ports/ticket.repository.port.js';
import type {
  IDoorTicket,
  ITicketCheckInCommand,
  ITicketRecord,
  ITicketSearchFilter,
  ITicketSearchRow,
  TicketCheckInLogResult,
} from '../domain/tickets.types.js';
import { ticketNotFound, ticketUsed, ticketWrongEvent } from './ticket-errors.js';

const PHONE_SUFFIX_MIN_DIGITS = 4;

/**
 * The door (BRIEF-143 P-2 to P-4, P-6). A check-in writes once — the conditional update — so two devices scanning
 * the same ticket get one 200 and one TICKET_USED (I-1). No transaction (one statement) and no audit row (`ticket`
 * has no audit columns). Event status and time are not checked at the door; search is limited to the night (Q9).
 */
@Injectable()
export class TicketDoorService {
  private readonly logger = new Logger(TicketDoorService.name);

  public constructor(private readonly ticketRepository: ITicketRepository) {}

  public async checkIn(command: ITicketCheckInCommand): Promise<TicketCheckInResult> {
    const ticket = await this.findTicket(command);
    const checkedInAt = await this.claimTicket(ticket, command);
    const purchase = await this.ticketRepository.ticketsOfHold(ticket.holdId);
    this.logCheckIn(command.eventId, 'ok');
    return this.buildResult(ticket, checkedInAt, purchase);
  }

  public async search(query: TicketSearchQuery): Promise<TicketSearchList> {
    await this.verifyDoorWindow(query.eventId);
    const rows = await this.ticketRepository.search(this.buildSearchFilter(query));
    return rows.map((row) => this.toSearchRow(row));
  }

  private async findTicket(command: ITicketCheckInCommand): Promise<IDoorTicket> {
    const ticket = await this.ticketRepository.findDoorTicket(command.eventId, command.code);
    if (ticket) return ticket;
    throw await this.buildMissingTicketError(command);
  }

  private async buildMissingTicketError(command: ITicketCheckInCommand): Promise<DomainException> {
    const isInOtherEvent = await this.ticketRepository.existsInOtherEvent(command.eventId, command.code);
    this.logCheckIn(command.eventId, isInOtherEvent ? 'wrong_event' : 'not_found');
    return isInOtherEvent ? ticketWrongEvent() : ticketNotFound();
  }

  /** I-1: the update is the only write; when it changes nothing, someone already checked this ticket in. */
  private async claimTicket(ticket: IDoorTicket, command: ITicketCheckInCommand): Promise<Date> {
    const checkedInAt = await this.ticketRepository.markCheckedIn(ticket.id, command.staffId);
    if (checkedInAt) return checkedInAt;
    throw await this.buildUsedError(ticket, command.eventId);
  }

  /** P-2: a retry after a lost response gets this too, with the caller's own name (accepted — the screen shows it). */
  private async buildUsedError(ticket: IDoorTicket, eventId: string): Promise<DomainException> {
    const record = await this.ticketRepository.findCheckIn(ticket.id);
    this.logCheckIn(eventId, 'used');
    return ticketUsed({ checkedInAt: record.checkedInAt.toISOString(), checkedInByName: record.checkedInByName });
  }

  /** P-3: the purchase is ordered by `short_code`; `otherUnused` keeps that order. */
  private buildResult(ticket: IDoorTicket, checkedInAt: Date, purchase: ITicketRecord[]): TicketCheckInResult {
    return {
      shortCode: ticket.shortCode,
      buyerName: ticket.buyerName,
      position: purchase.findIndex((item) => item.id === ticket.id) + 1,
      holdQty: ticket.holdQty,
      checkedInAt: checkedInAt.toISOString(),
      otherUnused: purchase
        .filter((item) => item.id !== ticket.id && item.checkedInAt === null)
        .map((item) => item.shortCode),
    };
  }

  private async verifyDoorWindow(eventId: string): Promise<void> {
    const isOpen = await this.ticketRepository.isWithinDoorWindow(eventId);
    if (!isOpen) throw new DomainException('NOT_FOUND', 'ไม่พบอีเวนต์', 404);
  }

  /** P-4: `\` is escaped first, then `%` and `_`, so every character of q matches itself. */
  private buildSearchFilter(query: TicketSearchQuery): ITicketSearchFilter {
    const digits = query.q.replace(/\D/g, '');
    return {
      eventId: query.eventId,
      namePattern: query.q.replace(/\\/g, '\\\\').replace(/[%_]/g, (wildcard) => `\\${wildcard}`),
      phoneDigits: digits.length >= PHONE_SUFFIX_MIN_DIGITS ? digits : null,
    };
  }

  private toSearchRow(row: ITicketSearchRow): TicketSearchRow {
    return {
      shortCode: row.shortCode,
      buyerName: row.buyerName,
      phoneLast4: row.phoneLast4,
      checkedInAt: row.checkedInAt ? row.checkedInAt.toISOString() : null,
    };
  }

  /** P-6 (design *Observability*): never the buyer's name or phone. */
  private logCheckIn(eventId: string, result: TicketCheckInLogResult): void {
    this.logger.log(`ticket.check_in eventId=${eventId} result=${result}`);
  }
}
