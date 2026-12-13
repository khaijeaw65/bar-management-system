import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Clock } from '../../../common/clock.js';
import { IEventRepository } from '../domain/ports/event.repository.port.js';
import { IPromptPayQr } from '../domain/ports/promptpay-qr.port.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { IHoldDraft, INewTicketHold, IOnSaleEvent, ITicketHold, ITicketHoldRequest } from '../domain/tickets.types.js';
import { holdLimit, soldOut, ticketEventNotOnSale, ticketNightTakenByWholeBar } from './ticket-errors.js';
import {
  holdAmount,
  holdExpiresAt,
  onSaleEvent,
  phoneSeatsLeft,
  seatsAvailable,
  ticketPhonePurgeAt,
  unitPriceAt,
} from './ticket-hold-fields.js';

/**
 * The transaction of a guest hold (BRIEF-141 P-3, I-2). Locks in the order event row → night lock → venue row
 * (`payloadFor`, FOR SHARE), the order every other writer of those rows uses, so no cycle. The event row lock
 * serialises every hold and every capacity edit of the event, so the seat and per-phone counts read here cannot
 * be raced. Catches nothing: any error rolls back and goes up (TX-3). The bot check and limits stay outside.
 */
@Injectable()
export class TicketHoldWriter {
  public constructor(
    private readonly eventRepository: IEventRepository,
    private readonly nightLock: IReservationNightLock,
    private readonly ticketHoldRepository: ITicketHoldRepository,
    private readonly promptPayQr: IPromptPayQr,
    private readonly clock: Clock,
  ) {}

  /** One `now` for every comparison and column of this hold. */
  @Transactional()
  public async insert(request: ITicketHoldRequest): Promise<ITicketHold> {
    const now = this.clock.now();
    const event = await this.lockEventOnSale(request.eventId, now);
    await this.verifyNoWholeBar(event);
    await this.verifyWithinCaps(event, request, now);
    await this.verifySeatsLeft(event, request.qty);
    return await this.saveHold(event, request, now);
  }

  private async lockEventOnSale(eventId: string, now: Date): Promise<IOnSaleEvent> {
    const locked = await this.eventRepository.lockById(eventId);
    const event = locked ? onSaleEvent(locked, now) : null;
    if (!event) throw ticketEventNotOnSale();
    return event;
  }

  /** Events PS4, as EventService does at publish: the night lock first, then the confirmed-whole-bar overlap. */
  private async verifyNoWholeBar(event: IOnSaleEvent): Promise<void> {
    await this.nightLock.acquire(event);
    if (await this.eventRepository.overlapsWholeBarBooking(event)) throw ticketNightTakenByWholeBar();
  }

  /** P-3.3 then P-3.4: per order, then per phone (paid + unexpired held). */
  private async verifyWithinCaps(event: IOnSaleEvent, request: ITicketHoldRequest, now: Date): Promise<void> {
    if (request.qty > event.maxPerOrder) throw holdLimit('per_order', event.maxPerOrder);
    const used = await this.ticketHoldRepository.phoneUse({ eventId: event.id, buyerPhone: request.buyerPhone, now });
    if (used + request.qty > event.maxPerPhone) throw holdLimit('per_phone', phoneSeatsLeft(event.maxPerPhone, used));
  }

  /** P-3.5: counted after the event row lock, so a concurrent hold is either done or waiting (I-2). */
  private async verifySeatsLeft(event: IOnSaleEvent, qty: number): Promise<void> {
    const counts = await this.eventRepository.ticketCounts(event.id);
    const available = seatsAvailable(event.capacity, counts.sold, counts.held);
    if (qty > available) throw soldOut(available);
  }

  private async saveHold(event: IOnSaleEvent, request: ITicketHoldRequest, now: Date): Promise<ITicketHold> {
    const draft: IHoldDraft = { event, request, now, unitPrice: unitPriceAt(event, now) };
    const amount = holdAmount(draft.unitPrice, request.qty);
    const qrPayload = await this.promptPayQr.payloadFor(amount);
    return await this.ticketHoldRepository.insert(this.buildHold(draft, amount, qrPayload));
  }

  private buildHold(context: IHoldDraft, amount: string, qrPayload: string): INewTicketHold {
    return {
      eventId: context.event.id,
      buyerName: context.request.buyerName,
      buyerPhone: context.request.buyerPhone,
      consentAt: context.now,
      qty: context.request.qty,
      unitPrice: context.unitPrice,
      amount,
      qrPayload,
      expiresAt: holdExpiresAt(context.now),
      phonePurgeAt: ticketPhonePurgeAt(context.event.startsAt),
    };
  }
}
