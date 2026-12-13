import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { TicketPurchase, TicketView } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import { DomainException } from '../../../common/domain-exception.js';
import { SlipVerifier, type SlipCheck } from '../../payment/domain/ports/slip-verifier.port.js';
import { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { IIssuedTicket, ISlipHold, TicketIssueOutcome, TicketsOutcome } from '../domain/tickets.types.js';
import { PublicRateLimit } from './public-rate-limit.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { RateLimitedException } from './rate-limited.exception.js';
import type { VerifiedSlip } from './reservation-payment.types.js';
import { buildSlipRejectAuditFields, providerRejection } from './reservation-slip-errors.js';
import { AUDITED_TICKET_SLIP_CODES, holdExpiredSoldOut, ticketHoldNotFound } from './ticket-errors.js';
import { TicketIssueWriter } from './ticket-issue-writer.js';
import type { ITicketSlipCommand } from './ticket-slip.types.js';

/**
 * A guest's slip for a hold (BRIEF-142 P-2). Deliberately not `@Transactional()`: the IP limit, the hold read and
 * EasySlip run outside any transaction (TX-4 / NEST-55); TicketIssueWriter is the transaction; a refusal it throws
 * after EasySlip verified the slip is audited in its own transaction after the rollback (TX-3). Logs carry the hold
 * id, qty and error code — never the name, phone or slip ref (P-6, SEC-5).
 */
@Injectable()
export class TicketSlipService {
  private readonly logger = new Logger(TicketSlipService.name);

  public constructor(
    private readonly ticketHoldRepository: ITicketHoldRepository,
    private readonly rateLimit: PublicRateLimit,
    private readonly slipVerifier: SlipVerifier,
    private readonly writer: TicketIssueWriter,
    private readonly auditLogService: AuditLogService,
  ) {}

  public async submit(command: ITicketSlipCommand): Promise<TicketPurchase> {
    this.verifyIpAllowed(await this.rateLimit.hitSlipIp(command.ip));
    const outcome = await this.issueLogged(command);
    return this.toPurchase(outcome);
  }

  private verifyIpAllowed(result: IRateLimitResult): void {
    if (!result.allowed) throw new RateLimitedException(result.retryAfterSeconds);
  }

  private async issueLogged(command: ITicketSlipCommand): Promise<TicketsOutcome> {
    try {
      const outcome = await this.verifyAndIssue(command);
      this.logIssued(outcome);
      return outcome;
    } catch (error) {
      this.logRejection(command.holdId, error);
      throw error;
    }
  }

  private async verifyAndIssue(command: ITicketSlipCommand): Promise<TicketsOutcome> {
    const hold = await this.loadOpenHold(command.holdId);
    const slip = await this.verifyExternally(hold, command.slip);
    const outcome = await this.issueOrAuditReject(hold, slip);
    return this.requireTickets(outcome);
  }

  /** A `rejected` hold only comes from a late sold-out slip (P-3.4): answered again without calling EasySlip. */
  private async loadOpenHold(holdId: string): Promise<ISlipHold> {
    const hold = await this.ticketHoldRepository.findSlipHold(holdId);
    if (!hold) throw ticketHoldNotFound();
    if (hold.status === 'rejected') throw holdExpiredSoldOut();
    return hold;
  }

  /** No audit row on a provider refusal: nothing about the hold changed and no slip ref is known (P-2). */
  private async verifyExternally(hold: ISlipHold, slip: SlipCheck): Promise<VerifiedSlip> {
    const result = await this.slipVerifier.verify(slip, { expectedAmount: hold.amount });
    if (result.kind !== 'verified') throw providerRejection(result);
    return result;
  }

  private async issueOrAuditReject(hold: ISlipHold, slip: VerifiedSlip): Promise<TicketIssueOutcome> {
    try {
      return await this.writer.issue(hold, slip);
    } catch (error) {
      await this.auditIfRejected(hold.id, slip, error);
      throw error;
    }
  }

  /** P-3.4: the writer committed the rejected hold; throwing there would have rolled the record back. */
  private requireTickets(outcome: TicketIssueOutcome): TicketsOutcome {
    if (outcome.kind === 'rejected') throw holdExpiredSoldOut();
    return outcome;
  }

  private async auditIfRejected(holdId: string, slip: VerifiedSlip, error: unknown): Promise<void> {
    if (!(error instanceof DomainException) || !AUDITED_TICKET_SLIP_CODES.has(error.code)) return;
    await this.recordRejection(holdId, error.code, slip);
  }

  @Transactional()
  private async recordRejection(holdId: string, reason: string, slip: VerifiedSlip): Promise<void> {
    await this.auditLogService.record({
      entity: 'ticket_hold',
      entityId: holdId,
      action: 'REJECT',
      changedFields: buildSlipRejectAuditFields(reason, { transRef: slip.transRef, amount: slip.amount }),
    });
  }

  /** P-3.8: tickets come ordered by `short_code`; the first one's token opens the whole purchase. */
  private toPurchase(outcome: TicketsOutcome): TicketPurchase {
    const first = outcome.tickets[0];
    if (!first) throw new Error(`hold ${outcome.holdId} settled without tickets`);
    return {
      holdId: outcome.holdId,
      eTicketToken: first.token,
      tickets: outcome.tickets.map((ticket) => this.toTicketView(ticket)),
    };
  }

  private toTicketView(ticket: IIssuedTicket): TicketView {
    return { shortCode: ticket.shortCode, checkedInAt: ticket.checkedInAt?.toISOString() ?? null };
  }

  /** P-6: a first issue only; a repeat slip re-tokens tickets that were already logged. */
  private logIssued(outcome: TicketsOutcome): void {
    if (outcome.kind !== 'issued') return;
    this.logger.log(`ticket.issued holdId=${outcome.holdId} qty=${outcome.qty}`);
  }

  private logRejection(holdId: string, error: unknown): void {
    if (!(error instanceof DomainException)) return;
    this.logger.log(`ticket.slip_rejected holdId=${holdId} code=${error.code}`);
  }
}
