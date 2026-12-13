import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ITicketRepository } from '../domain/ports/ticket.repository.port.js';
import type { IIssuedTicket, INewTicket, ISlipHold, ITicketRecord, ITicketTokenRotation } from '../domain/tickets.types.js';
import { newShortCode, newTicketToken, tokenHash } from './ticket-codes.js';

// P-3.7: 32^6 ≈ 1.07 billion codes per event, so a fifth collision round means something else is wrong.
const MAX_CODE_ROUNDS = 5;

/**
 * The ticket rows of a hold (BRIEF-142 P-3.7, P-3.8, P-4). Called only inside TicketIssueWriter's transaction, with
 * the event row locked, so no other issue for the event can take a code between the check and the insert.
 * Plain tokens live in memory only; the rows keep their SHA-256.
 */
@Injectable()
export class TicketIssuer {
  public constructor(private readonly ticketRepository: ITicketRepository) {}

  /** `qty` new tickets, ordered by `short_code` (the first one's token is the purchase link — P-3.8). */
  public async issue(hold: ISlipHold): Promise<IIssuedTicket[]> {
    const codes = await this.generateUniqueCodes(hold.eventId, hold.qty);
    const tickets = this.buildIssuedTickets(codes);
    await this.ticketRepository.insertTickets(tickets.map((ticket) => this.toNewTicket(hold, ticket)));
    return tickets;
  }

  /** P-4: the same tickets, each with a fresh token; the old links stop working, the door codes do not change. */
  public async rotate(holdId: string): Promise<IIssuedTicket[]> {
    const stored = await this.ticketRepository.ticketsOfHold(holdId);
    const tickets = stored.map((ticket) => this.withNewToken(ticket));
    await this.ticketRepository.rotateTokens(tickets.map((ticket) => this.toRotation(ticket)));
    return tickets;
  }

  /** One check per round for the whole batch; a bounded retry, not a query per ticket. */
  private async generateUniqueCodes(eventId: string, qty: number): Promise<string[]> {
    let codes = this.drawCodes([], qty);
    for (let round = 0; round < MAX_CODE_ROUNDS; round += 1) {
      const taken = await this.ticketRepository.existingCodes(eventId, codes);
      if (taken.length === 0) return codes;
      codes = this.drawCodes(codes.filter((code) => !taken.includes(code)), qty);
    }
    throw new Error(`ticket codes still collide after ${MAX_CODE_ROUNDS} rounds`);
  }

  /** Keeps the codes that passed and draws the rest, never repeating a code inside the batch. */
  private drawCodes(kept: string[], qty: number): string[] {
    const codes = new Set(kept);
    while (codes.size < qty) codes.add(newShortCode());
    return [...codes];
  }

  private buildIssuedTickets(codes: string[]): IIssuedTicket[] {
    return [...codes].sort().map((shortCode) => ({
      ticketId: randomUUID(),
      shortCode,
      checkedInAt: null,
      token: newTicketToken(),
    }));
  }

  private toNewTicket(hold: ISlipHold, ticket: IIssuedTicket): INewTicket {
    return {
      id: ticket.ticketId,
      eventId: hold.eventId,
      holdId: hold.id,
      shortCode: ticket.shortCode,
      codeHash: tokenHash(ticket.token),
    };
  }

  private withNewToken(ticket: ITicketRecord): IIssuedTicket {
    return { ticketId: ticket.id, shortCode: ticket.shortCode, checkedInAt: ticket.checkedInAt, token: newTicketToken() };
  }

  private toRotation(ticket: IIssuedTicket): ITicketTokenRotation {
    return { ticketId: ticket.ticketId, codeHash: tokenHash(ticket.token) };
  }
}
