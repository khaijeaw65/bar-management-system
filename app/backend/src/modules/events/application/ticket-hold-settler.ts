import { Injectable } from '@nestjs/common';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import { ITicketHoldRepository } from '../domain/ports/ticket-hold.repository.port.js';
import type { ISlipHold } from '../domain/tickets.types.js';
import type { VerifiedSlip } from './reservation-payment.types.js';
import { buildSlipRejectAuditFields } from './reservation-slip-errors.js';
import { buildSlipPaidAuditFields } from './ticket-errors.js';

/**
 * Writes what a slip did to its hold, with the audit row, inside TicketIssueWriter's transaction (BRIEF-142 P-3.4,
 * P-3.6). Split from the writer to keep each class within five injections (NEST-71).
 */
@Injectable()
export class TicketHoldSettler {
  public constructor(
    private readonly ticketHoldRepository: ITicketHoldRepository,
    private readonly auditLogService: AuditLogService,
    private readonly clock: Clock,
  ) {}

  /** P-3.6: `held → paid`, the slip ref and amount, the paid time. */
  public async markPaid(hold: ISlipHold, slip: VerifiedSlip): Promise<void> {
    await this.ticketHoldRepository.savePaid({
      holdId: hold.id,
      slipTransRef: slip.transRef,
      slipAmount: slip.amount,
      paidAt: this.clock.now(),
    });
    await this.auditLogService.record(this.buildPaidAudit(hold, slip));
  }

  /** P-3.4: a late slip with no seat left — the hold keeps the slip that arrived; the guest is refunded by hand. */
  public async markRejected(hold: ISlipHold, slip: VerifiedSlip): Promise<void> {
    await this.ticketHoldRepository.saveRejected({ holdId: hold.id, slipTransRef: slip.transRef, slipAmount: slip.amount });
    await this.auditLogService.record(this.buildRejectedAudit(hold, slip));
  }

  private buildPaidAudit(hold: ISlipHold, slip: VerifiedSlip): AuditRecord {
    return {
      entity: 'ticket_hold',
      entityId: hold.id,
      action: 'UPDATE',
      changedFields: buildSlipPaidAuditFields(slip.transRef, slip.amount),
    };
  }

  private buildRejectedAudit(hold: ISlipHold, slip: VerifiedSlip): AuditRecord {
    return {
      entity: 'ticket_hold',
      entityId: hold.id,
      action: 'REJECT',
      changedFields: buildSlipRejectAuditFields('HOLD_EXPIRED_SOLD_OUT', { transRef: slip.transRef, amount: slip.amount }),
    };
  }
}
