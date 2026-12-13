import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { toSatang } from '../../../common/money.js';
import { ISlipLedger } from '../../payment/domain/ports/slip-ledger.port.js';
import type { IEventRecord } from '../domain/events.types.js';
import { IEventRepository } from '../domain/ports/event.repository.port.js';
import { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { ILockedSlipHold, ISlipHold, TicketIssueOutcome } from '../domain/tickets.types.js';
import type { VerifiedSlip } from './reservation-payment.types.js';
import { invalidPaymentTransition } from './reservation-payment-fields.js';
import { receiverUnclear, wrongReceiver } from './reservation-slip-errors.js';
import { slipAmountMismatch, ticketHoldNotFound } from './ticket-errors.js';
import { TicketHoldSettler } from './ticket-hold-settler.js';
import { TicketIssuer } from './ticket-issuer.js';

/**
 * The transaction that spends a verified slip on a hold and issues its tickets (BRIEF-142 P-3, DR-041, I-2, I-3).
 * Lock order: event row → hold row → `used_slip` — the event first so seat counts and code checks cannot be raced,
 * `used_slip` last as in every other slip owner, so no cycle with a bill or a deposit. Catches nothing: a refusal
 * rolls everything back (TX-3); only the late sold-out case commits a record and returns `rejected`.
 */
@Injectable()
export class TicketIssueWriter {
  public constructor(
    private readonly eventRepository: IEventRepository,
    private readonly ticketHoldRepository: ITicketHoldRepository,
    private readonly slipLedger: ISlipLedger,
    private readonly settler: TicketHoldSettler,
    private readonly issuer: TicketIssuer,
  ) {}

  @Transactional()
  public async issue(target: ISlipHold, slip: VerifiedSlip): Promise<TicketIssueOutcome> {
    const event = await this.lockEvent(target.eventId);
    const hold = await this.lockHold(target.id);
    return await this.settle(event, hold, slip);
  }

  private async lockEvent(eventId: string): Promise<IEventRecord> {
    const event = await this.eventRepository.lockById(eventId);
    if (!event) throw ticketHoldNotFound();
    return event;
  }

  private async lockHold(holdId: string): Promise<ILockedSlipHold> {
    const hold = await this.ticketHoldRepository.lockHold(holdId);
    if (!hold) throw ticketHoldNotFound();
    return hold;
  }

  /** P-3.2 → P-3.7 in order: repeat, state, receiver and amount, late seats, then spend and issue. */
  private async settle(event: IEventRecord, hold: ILockedSlipHold, slip: VerifiedSlip): Promise<TicketIssueOutcome> {
    if (this.isRepeatOf(hold, slip)) return await this.reissue(hold);
    this.verifyHeld(hold);
    this.verifySlipMatches(hold, slip);
    if (await this.isLateWithoutSeats(event, hold)) return await this.reject(hold, slip);
    return await this.pay(hold, slip);
  }

  /** P-4: reached only after EasySlip verified this slip again, so the hold id alone gives nothing. */
  private isRepeatOf(hold: ILockedSlipHold, slip: VerifiedSlip): boolean {
    return hold.status === 'paid' && hold.slipTransRef === slip.transRef;
  }

  /** P-3.2: paid by another slip, or rejected (late, sold out) — the slip is not spent. */
  private verifyHeld(hold: ILockedSlipHold): void {
    if (hold.status !== 'held') throw invalidPaymentTransition();
  }

  /** P-3.3, PS3: the exact amount — more is refused too, so a guest is never charged above the price. */
  private verifySlipMatches(hold: ILockedSlipHold, slip: VerifiedSlip): void {
    if (slip.receiverMatch === 'not_matched') throw wrongReceiver();
    if (slip.receiverMatch === 'unknown') throw receiverUnclear();
    if (toSatang(slip.amount) !== toSatang(hold.amount)) throw slipAmountMismatch();
  }

  /** P-3.4, R2: a late slip takes seats only if they are still free; a NULL capacity counts as none (Rev 2). */
  private async isLateWithoutSeats(event: IEventRecord, hold: ILockedSlipHold): Promise<boolean> {
    if (!hold.isExpired) return false;
    if (event.capacity === null) return true;
    const counts = await this.eventRepository.ticketCounts(event.id);
    const ownSeatsCounted = hold.isCountedAsHeld ? hold.qty : 0;
    return counts.sold + counts.held - ownSeatsCounted + hold.qty > event.capacity;
  }

  /** P-3.4: the money arrived, so the slip is spent here too and can pay nothing else; this commits. */
  private async reject(hold: ILockedSlipHold, slip: VerifiedSlip): Promise<TicketIssueOutcome> {
    await this.spendSlip(hold, slip);
    await this.settler.markRejected(hold, slip);
    return { kind: 'rejected' };
  }

  private async pay(hold: ILockedSlipHold, slip: VerifiedSlip): Promise<TicketIssueOutcome> {
    await this.spendSlip(hold, slip);
    await this.settler.markPaid(hold, slip);
    return { kind: 'issued', holdId: hold.id, qty: hold.qty, tickets: await this.issuer.issue(hold) };
  }

  private async reissue(hold: ILockedSlipHold): Promise<TicketIssueOutcome> {
    return { kind: 'reissued', holdId: hold.id, tickets: await this.issuer.rotate(hold.id) };
  }

  /** I-3: a ref already spent on a bill, a deposit or another hold throws SLIP_ALREADY_USED and rolls back. */
  private async spendSlip(hold: ILockedSlipHold, slip: VerifiedSlip): Promise<void> {
    await this.slipLedger.spend({ transRef: slip.transRef, ownerType: 'ticket_hold', ownerId: hold.id });
  }
}
