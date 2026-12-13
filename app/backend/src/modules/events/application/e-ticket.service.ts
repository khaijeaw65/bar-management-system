import { Injectable } from '@nestjs/common';
import type { PublicETicket, TicketView } from '@bar/contracts';
import { ITicketRepository } from '../domain/ports/ticket.repository.port.js';
import type { IETicketPurchase, ITicketRecord } from '../domain/tickets.types.js';
import { EventPhotoService } from './event-photo.service.js';
import { isTicketToken, tokenHash } from './ticket-codes.js';
import { eTicketNotFound } from './ticket-errors.js';

/**
 * The guest's e-ticket page (BRIEF-142 P-5): the link token is hashed and looked up — the database never holds it.
 * Any ticket's token opens the whole purchase (design Q5). No phone and no amount leave this service.
 */
@Injectable()
export class ETicketService {
  public constructor(
    private readonly ticketRepository: ITicketRepository,
    private readonly eventPhotoService: EventPhotoService,
  ) {}

  public async read(token: string): Promise<PublicETicket> {
    const purchase = await this.findPurchase(token);
    const posterUrl = await this.eventPhotoService.urlFor(purchase.posterKey);
    return this.toETicket(purchase, posterUrl);
  }

  /** P-1: a malformed token is answered like an unknown one, without a query. */
  private async findPurchase(token: string): Promise<IETicketPurchase> {
    if (!isTicketToken(token)) throw eTicketNotFound();
    const purchase = await this.ticketRepository.findPurchaseByTokenHash(tokenHash(token));
    if (!purchase) throw eTicketNotFound();
    return purchase;
  }

  private toETicket(purchase: IETicketPurchase, posterUrl: string | null): PublicETicket {
    return {
      event: {
        id: purchase.eventId,
        title: purchase.title,
        startsAt: purchase.startsAt.toISOString(),
        endsAt: purchase.endsAt.toISOString(),
        posterUrl,
      },
      buyerName: purchase.buyerName,
      tickets: purchase.tickets.map((ticket) => this.toTicketView(ticket)),
    };
  }

  private toTicketView(ticket: ITicketRecord): TicketView {
    return { shortCode: ticket.shortCode, checkedInAt: ticket.checkedInAt?.toISOString() ?? null };
  }
}
