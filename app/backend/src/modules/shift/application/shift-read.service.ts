import { Injectable, Logger } from '@nestjs/common';
import type { CurrentShift, OpenTab, ShiftDetail, ShiftList, ShiftListItem, ShiftListQuery } from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { ILiveVisitRecord } from '../../venue/domain/visit.types.js';
import { VisitService } from '../../venue/application/visit.service.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import type { IShiftRecord, IShiftTotals, IShiftWindow } from '../domain/shift.types.js';
import { summaryOf } from './shift-money.js';
import { toShift } from './shift-presenter.js';
import { ShiftSummaryQuery } from './shift-summary.query.js';
import type { IShiftMoney } from './shift.types.js';

/** Reads: an open shift is live (window ends now); a closed shift is its snapshot (I-2). */
@Injectable()
export class ShiftReadService {
  private readonly logger = new Logger(ShiftReadService.name);

  public constructor(
    private readonly shiftRepository: IShiftRepository,
    private readonly shiftSummaryQuery: ShiftSummaryQuery,
    private readonly visitService: VisitService,
    private readonly clock: Clock,
  ) {}

  public async current(): Promise<CurrentShift> {
    const shift = await this.requireOpenShift();
    const money = await this.shiftSummaryQuery.live(shift.id, this.liveWindow(shift));
    const openTabs = await this.visitService.listLive();
    return this.toCurrent(shift, money, openTabs);
  }

  public async detail(id: string): Promise<ShiftDetail> {
    const shift = await this.requireShift(id);
    return await this.detailOf(shift);
  }

  public async list(query: ShiftListQuery): Promise<ShiftList> {
    const shifts = await this.shiftRepository.listByBusinessDate(query.from, query.to);
    const liveTotals = await this.openShiftTotals(shifts);
    return this.toList(shifts, liveTotals);
  }

  private async requireOpenShift(): Promise<IShiftRecord> {
    const shift = await this.shiftRepository.findOpen();
    if (!shift) throw new DomainException('NO_OPEN_SHIFT', 'ไม่มีกะที่เปิดอยู่', 409);
    return shift;
  }

  private async requireShift(id: string): Promise<IShiftRecord> {
    const shift = await this.shiftRepository.findById(id);
    if (!shift) throw new DomainException('NOT_FOUND', 'ไม่พบกะ', 404);
    return shift;
  }

  private liveWindow(shift: IShiftRecord): IShiftWindow {
    return { start: shift.windowStart, end: this.clock.now() };
  }

  private toCurrent(shift: IShiftRecord, money: IShiftMoney, openTabs: readonly ILiveVisitRecord[]): CurrentShift {
    return {
      shift: toShift(shift),
      summary: summaryOf(money.totals),
      handConfirmed: money.handConfirmed,
      openTabs: this.toOpenTabs(openTabs),
    };
  }

  private toOpenTabs(visits: readonly ILiveVisitRecord[]): OpenTab[] {
    return visits.map((visit) => ({ visitId: visit.id, tableLabel: visit.seatLabel, openedAt: visit.openedAt.toISOString() }));
  }

  private async detailOf(shift: IShiftRecord): Promise<ShiftDetail> {
    if (shift.totals) return await this.closedDetail(shift, shift.totals);
    return await this.liveDetail(shift);
  }

  private async closedDetail(shift: IShiftRecord, totals: IShiftTotals): Promise<ShiftDetail> {
    const handConfirmed = await this.shiftSummaryQuery.closedList(shift.id, this.closedWindow(shift));
    // A payment committed just after the close read but stamped before closed_at is outside the snapshot (P-3).
    if (handConfirmed.length !== totals.manualCount) this.logger.warn(`shift.snapshot_drift shiftId=${shift.id}`);
    return { shift: toShift(shift), summary: summaryOf(totals), handConfirmed, openTabCount: shift.openTabCount };
  }

  private async liveDetail(shift: IShiftRecord): Promise<ShiftDetail> {
    const money = await this.shiftSummaryQuery.live(shift.id, this.liveWindow(shift));
    return {
      shift: toShift(shift),
      summary: summaryOf(money.totals),
      handConfirmed: money.handConfirmed,
      openTabCount: shift.openTabCount,
    };
  }

  private closedWindow(shift: IShiftRecord): IShiftWindow {
    if (!shift.closedAt) throw new Error('closed shift without closed_at');
    return { start: shift.windowStart, end: shift.closedAt };
  }

  /** At most one shift is open (I-1), so the list makes at most one live window read. */
  private async openShiftTotals(shifts: readonly IShiftRecord[]): Promise<IShiftTotals | null> {
    const open = shifts.find((shift) => shift.totals === null);
    if (!open) return null;
    return (await this.shiftSummaryQuery.live(open.id, this.liveWindow(open))).totals;
  }

  private toList(shifts: readonly IShiftRecord[], liveTotals: IShiftTotals | null): ShiftList {
    return { items: shifts.map((shift) => this.toListItem(shift, shift.totals ?? liveTotals)) };
  }

  private toListItem(shift: IShiftRecord, totals: IShiftTotals | null): ShiftListItem {
    if (!totals) throw new Error(`no totals for shift ${shift.id}`);
    return { ...toShift(shift), summary: summaryOf(totals), openTabCount: shift.openTabCount };
  }
}
