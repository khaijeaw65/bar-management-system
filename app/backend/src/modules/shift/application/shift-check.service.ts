import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { HandConfirmedItem } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import { ShiftCheckTakenError } from '../domain/shift.errors.js';
import type { IShiftCheckRecord } from '../domain/shift.types.js';
import { handConfirmedItem } from './shift-money.js';
import { ShiftSummaryQuery } from './shift-summary.query.js';
import type { ICheckPaymentInput, ILockedTarget, IUncheckPaymentInput } from './shift.types.js';

/** Tick / un-tick a hand-confirmed transfer of the open shift. Both serialize on the open row with close (P-5). */
@Injectable()
export class ShiftCheckService {
  public constructor(
    private readonly shiftRepository: IShiftRepository,
    private readonly shiftSummaryQuery: ShiftSummaryQuery,
    private readonly auditLogService: AuditLogService,
    private readonly clock: Clock,
  ) {}

  public async check(input: ICheckPaymentInput): Promise<HandConfirmedItem> {
    try {
      return await this.tickLocked(input);
    } catch (error) {
      return await this.retryIfTaken(error, input);
    }
  }

  public async uncheck(input: IUncheckPaymentInput): Promise<HandConfirmedItem> {
    return await this.untickLocked(input);
  }

  /** The failed insert rolled back (TX-3); a new transaction finds the live tick and keeps it. */
  private async retryIfTaken(error: unknown, input: ICheckPaymentInput): Promise<HandConfirmedItem> {
    if (!(error instanceof ShiftCheckTakenError)) throw error;
    return await this.tickLocked(input);
  }

  @Transactional()
  private async tickLocked(input: ICheckPaymentInput): Promise<HandConfirmedItem> {
    const target = await this.lockTarget(input.paymentId);
    const kept = await this.shiftRepository.findLiveCheck(target.shift.id, input.paymentId);
    const check = kept ?? (await this.insertTick(target, input));
    return handConfirmedItem(target.payment, check);
  }

  @Transactional()
  private async untickLocked(input: IUncheckPaymentInput): Promise<HandConfirmedItem> {
    const target = await this.lockTarget(input.paymentId);
    const live = await this.shiftRepository.findLiveCheck(target.shift.id, input.paymentId);
    if (live) await this.removeTick(live, input.staffId, target.now);
    return handConfirmedItem(target.payment, null);
  }

  /** Lock the open shift, then test membership against its hand-confirmed list of `[windowStart, now)`. */
  private async lockTarget(paymentId: string): Promise<ILockedTarget> {
    const shift = await this.shiftRepository.lockOpen();
    if (!shift) throw new DomainException('NO_OPEN_SHIFT', 'ไม่มีกะที่เปิดอยู่', 409);
    const now = this.clock.now();
    const payment = await this.shiftSummaryQuery.tickTarget({ start: shift.windowStart, end: now }, paymentId);
    if (!payment) throw new DomainException('NOT_FOUND', 'ไม่พบรายการโอนที่ยืนยันเองในกะนี้', 404);
    return { shift, payment, now };
  }

  private async insertTick(target: ILockedTarget, input: ICheckPaymentInput): Promise<IShiftCheckRecord> {
    await this.shiftRepository.insertCheck({
      shiftId: target.shift.id,
      paymentId: target.payment.id,
      checkedBy: input.staffId,
      checkedAt: target.now,
      note: input.note,
    });
    const inserted = await this.shiftRepository.findLiveCheck(target.shift.id, target.payment.id);
    if (!inserted) throw new Error('shift_payment_check row missing after insert');
    return inserted;
  }

  /** Soft delete (DR-059): the row stays, with who and when; the audit row says the same. */
  private async removeTick(live: IShiftCheckRecord, staffId: string, now: Date): Promise<void> {
    await this.shiftRepository.removeCheck({ checkId: live.id, deletedBy: staffId, deletedAt: now });
    await this.auditLogService.record({
      entity: 'shift_payment_check',
      entityId: live.id,
      action: 'UPDATE',
      changedFields: {
        deletedAt: { from: null, to: now.toISOString() },
        deletedBy: { from: null, to: staffId },
      },
    });
  }
}
