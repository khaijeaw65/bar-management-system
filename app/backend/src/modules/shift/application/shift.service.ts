import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { Shift, ShiftAlreadyOpenData, ShiftDetail } from '@bar/contracts';
import { businessDate } from '../../../common/business-date.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import { VisitService } from '../../venue/application/visit.service.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import { ShiftAlreadyOpenError } from '../domain/shift.errors.js';
import type { IShiftRecord } from '../domain/shift.types.js';
import { summaryOf } from './shift-money.js';
import { toShift } from './shift-presenter.js';
import { ShiftSummaryQuery } from './shift-summary.query.js';
import type { IClosedShift, IOpenShiftInput, IReviewShiftInput, IShiftMoney } from './shift.types.js';

const NO_OPEN_SHIFT = 'ไม่มีกะที่เปิดอยู่';
const NOT_FOUND = 'ไม่พบกะ';

/** Open, close (snapshot, I-2) and review. Every write is guarded by state, so none takes an Idempotency-Key (P-10). */
@Injectable()
export class ShiftService {
  private readonly logger = new Logger(ShiftService.name);

  public constructor(
    private readonly shiftRepository: IShiftRepository,
    private readonly shiftSummaryQuery: ShiftSummaryQuery,
    private readonly venueSettingsService: VenueSettingsService,
    private readonly visitService: VisitService,
    private readonly clock: Clock,
  ) {}

  public async open(input: IOpenShiftInput): Promise<Shift> {
    try {
      return await this.openOnce(input);
    } catch (error) {
      return await this.recoverOpen(error, input);
    }
  }

  public async close(staffId: string): Promise<ShiftDetail> {
    const closed = await this.closeLocked(staffId);
    this.logClosed(closed);
    return closed.detail;
  }

  public async review(input: IReviewShiftInput): Promise<Shift> {
    const reviewed = await this.reviewLocked(input);
    return toShift(reviewed);
  }

  private async openOnce(input: IOpenShiftInput): Promise<Shift> {
    const opened = await this.insertShift(input);
    this.logger.log(`shift.opened shiftId=${opened.id}`);
    return toShift(opened);
  }

  @Transactional()
  private async insertShift(input: IOpenShiftInput): Promise<IShiftRecord> {
    const now = this.clock.now();
    const rule = await this.venueSettingsService.businessDayRule();
    const id = await this.shiftRepository.insert({
      businessDate: businessDate(now, rule.cutoff),
      openedBy: input.staffId,
      openedAt: now,
      note: input.note,
    });
    return this.requireShift(await this.shiftRepository.findById(id));
  }

  private async recoverOpen(error: unknown, input: IOpenShiftInput): Promise<Shift> {
    if (!(error instanceof ShiftAlreadyOpenError)) throw error;
    return await this.retryOrConflict(input);
  }

  /** After the failed insert rolled back (TX-3): read the open shift in a new statement for `details`. */
  private async retryOrConflict(input: IOpenShiftInput): Promise<Shift> {
    const open = await this.shiftRepository.findOpen();
    if (open) throw this.alreadyOpen(open);
    try {
      return await this.openOnce(input);
    } catch (error) {
      if (error instanceof ShiftAlreadyOpenError) throw this.alreadyOpen(await this.requireOpen());
      throw error;
    }
  }

  @Transactional()
  private async closeLocked(staffId: string): Promise<IClosedShift> {
    const shift = await this.lockOpenShift();
    const now = this.clock.now();
    const money = await this.shiftSummaryQuery.snapshot(shift.id, { start: shift.windowStart, end: now });
    // DR-065 (P-1): the live visits committed when this read runs — a display count; the shift lock does not cover visit.
    const openTabCount = (await this.visitService.listLive()).length;
    await this.shiftRepository.close({ shiftId: shift.id, closedBy: staffId, closedAt: now, totals: money.totals, openTabCount });
    const closed = this.requireShift(await this.shiftRepository.findById(shift.id));
    return { detail: this.toClosedDetail(closed, money), unclassifiedIds: money.unclassifiedIds };
  }

  @Transactional()
  private async reviewLocked(input: IReviewShiftInput): Promise<IShiftRecord> {
    const shift = this.requireShift(await this.shiftRepository.lockById(input.shiftId));
    this.verifyClosed(shift);
    if (shift.reviewedAt !== null) return shift;
    await this.shiftRepository.review({
      shiftId: shift.id,
      reviewedBy: input.staffId,
      reviewedAt: this.clock.now(),
      note: input.note,
    });
    return this.requireShift(await this.shiftRepository.findById(shift.id));
  }

  private async lockOpenShift(): Promise<IShiftRecord> {
    const shift = await this.shiftRepository.lockOpen();
    if (!shift) throw new DomainException('NO_OPEN_SHIFT', NO_OPEN_SHIFT, 409);
    return shift;
  }

  private async requireOpen(): Promise<IShiftRecord> {
    const open = await this.shiftRepository.findOpen();
    if (!open) throw new DomainException('CONFLICT', 'เปิดกะไม่สำเร็จ ลองอีกครั้ง', 409);
    return open;
  }

  private requireShift(shift: IShiftRecord | null): IShiftRecord {
    if (!shift) throw new DomainException('NOT_FOUND', NOT_FOUND, 404);
    return shift;
  }

  private verifyClosed(shift: IShiftRecord): void {
    if (shift.closedAt === null) throw new DomainException('SHIFT_NOT_CLOSED', 'ยังไม่ปิดกะนี้ ตรวจทานไม่ได้', 409);
  }

  private alreadyOpen(open: IShiftRecord): DomainException {
    const data: ShiftAlreadyOpenData = {
      details: { shiftId: open.id, openedByName: open.openedByName, openedAt: open.openedAt.toISOString() },
    };
    return new DomainException('SHIFT_ALREADY_OPEN', 'มีกะที่เปิดอยู่แล้ว', 409, data);
  }

  private toClosedDetail(shift: IShiftRecord, money: IShiftMoney): ShiftDetail {
    return {
      shift: toShift(shift),
      summary: summaryOf(money.totals),
      handConfirmed: money.handConfirmed,
      openTabCount: shift.openTabCount,
    };
  }

  /** Ids and amounts only, never notes (P-9). Written after commit (P-5). */
  private logClosed(closed: IClosedShift): void {
    const { shift, summary } = closed.detail;
    for (const paymentId of closed.unclassifiedIds) {
      this.logger.warn(`shift.unclassified_payment paymentId=${paymentId}`);
    }
    this.logger.log(
      `shift.closed shiftId=${shift.id} verified=${summary.transferVerified} manual=${summary.transferManual} cash=${summary.cash} manualUnchecked=${summary.manualUnchecked}`,
    );
  }
}
