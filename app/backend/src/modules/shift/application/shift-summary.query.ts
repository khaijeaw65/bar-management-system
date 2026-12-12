import { Injectable, Logger } from '@nestjs/common';
import type { HandConfirmedItem } from '@bar/contracts';
import { PaymentWindowQuery } from '../../payment/application/payment-window.query.js';
import type { IPaidPaymentRecord } from '../../payment/domain/payment.types.js';
import { IShiftRepository } from '../domain/ports/shift.repository.port.js';
import type { IShiftWindow } from '../domain/shift.types.js';
import {
  completedRows,
  handConfirmedItems,
  manualRows,
  totalsOf,
  unclassifiedRows,
} from './shift-money.js';
import type { IShiftMoney } from './shift.types.js';

/** Window → money buckets and the hand-confirmed list (P-3). Reads `payment` only through the payment module. */
@Injectable()
export class ShiftSummaryQuery {
  private readonly logger = new Logger(ShiftSummaryQuery.name);

  public constructor(
    private readonly paymentWindowQuery: PaymentWindowQuery,
    private readonly shiftRepository: IShiftRepository,
  ) {}

  /** An open shift: completed payments only; the list is the completed hand-confirmed ones. */
  public async live(shiftId: string, window: IShiftWindow): Promise<IShiftMoney> {
    const rows = await this.paymentWindowQuery.paidBetween(window.start, window.end);
    const checks = await this.shiftRepository.liveChecks(shiftId);
    const completed = this.classifiedCompleted(rows);
    return { totals: totalsOf(completed, checks), handConfirmed: handConfirmedItems(manualRows(completed), checks) };
  }

  /**
   * The close (P-5): one window read and one tick read. Totals use completed payments; the list uses the
   * closed-shift rule, so the close answer equals a later `GET /shifts/:id`.
   */
  public async snapshot(shiftId: string, window: IShiftWindow): Promise<IShiftMoney> {
    const rows = await this.paymentWindowQuery.paidBetween(window.start, window.end);
    const checks = await this.shiftRepository.liveChecks(shiftId);
    const completed = this.classifiedCompleted(rows);
    return { totals: totalsOf(completed, checks), handConfirmed: handConfirmedItems(manualRows(rows), checks) };
  }

  /** A closed shift: hand-confirmed payments in the window, any current status (I-2). */
  public async closedList(shiftId: string, window: IShiftWindow): Promise<HandConfirmedItem[]> {
    const rows = await this.paymentWindowQuery.paidBetween(window.start, window.end);
    const checks = await this.shiftRepository.liveChecks(shiftId);
    return handConfirmedItems(manualRows(rows), checks);
  }

  /** The completed hand-confirmed payment a tick may target in an open shift, or null. */
  public async tickTarget(window: IShiftWindow, paymentId: string): Promise<IPaidPaymentRecord | null> {
    const rows = await this.paymentWindowQuery.paidBetween(window.start, window.end);
    return manualRows(completedRows(rows)).find((row) => row.id === paymentId) ?? null;
  }

  private classifiedCompleted(rows: readonly IPaidPaymentRecord[]): IPaidPaymentRecord[] {
    const completed = completedRows(rows);
    for (const row of unclassifiedRows(completed)) {
      this.logger.warn(`shift.unclassified_payment paymentId=${row.id}`);
    }
    return completed;
  }
}
