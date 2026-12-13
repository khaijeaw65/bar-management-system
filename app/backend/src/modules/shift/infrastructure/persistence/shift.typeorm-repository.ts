import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { QueryFailedError, type EntityManager } from 'typeorm';
import { readText } from '../../../../common/persistence/row-values.js';
import { ShiftAlreadyOpenError, ShiftCheckTakenError } from '../../domain/shift.errors.js';
import type { IShiftRepository } from '../../domain/ports/shift.repository.port.js';
import type {
  INewShift,
  INewShiftCheck,
  IShiftCheckRecord,
  IShiftCheckRemoval,
  IShiftClose,
  IShiftRecord,
  IShiftReview,
} from '../../domain/shift.types.js';
import { ShiftPaymentCheckEntity } from './shift-payment-check.entity.js';
import { rowsOf, toCheckRecord, toShiftRecord } from './shift-row.mapper.js';
import { ShiftEntity } from './shift.entity.js';
import {
  LIVE_CHECKS,
  LIVE_CHECK_OF_PAYMENT,
  LOCK_OPEN_SHIFT,
  LOCK_SHIFT,
  SHIFTS_BY_BUSINESS_DATE,
  SHIFT_BY_ID,
  SHIFT_OPEN,
} from './shift.sql.js';

@Injectable()
export class ShiftTypeormRepository implements IShiftRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async insert(shift: INewShift): Promise<string> {
    const entity = this.shifts.create({
      businessDate: shift.businessDate,
      openedBy: shift.openedBy,
      openedAt: shift.openedAt,
      note: shift.note,
    });
    try {
      return (await this.shifts.save(entity)).id;
    } catch (error) {
      if (this.isUniqueViolation(error, 'uq_shift_one_open')) throw new ShiftAlreadyOpenError();
      throw error;
    }
  }

  public async findById(id: string): Promise<IShiftRecord | null> {
    return this.firstShift(await this.manager.query(SHIFT_BY_ID, [id]));
  }

  public async findOpen(): Promise<IShiftRecord | null> {
    return this.firstShift(await this.manager.query(SHIFT_OPEN));
  }

  public async lockOpen(): Promise<IShiftRecord | null> {
    const [locked] = rowsOf(await this.manager.query(LOCK_OPEN_SHIFT));
    if (!locked) return null;
    return this.findById(readText(locked.id));
  }

  public async lockById(id: string): Promise<IShiftRecord | null> {
    const [locked] = rowsOf(await this.manager.query(LOCK_SHIFT, [id]));
    if (!locked) return null;
    return this.findById(id);
  }

  public async listByBusinessDate(from: string, to: string): Promise<IShiftRecord[]> {
    const rows = rowsOf(await this.manager.query(SHIFTS_BY_BUSINESS_DATE, [from, to]));
    return rows.map((row) => toShiftRecord(row));
  }

  public async close(close: IShiftClose): Promise<void> {
    const entity = await this.shifts.findOneByOrFail({ id: close.shiftId });
    entity.closedBy = close.closedBy;
    entity.closedAt = close.closedAt;
    entity.totalTransferVerified = close.totals.transferVerified;
    entity.totalTransferManual = close.totals.transferManual;
    entity.totalCash = close.totals.cash;
    entity.manualCount = close.totals.manualCount;
    entity.manualUnchecked = close.totals.manualUnchecked;
    entity.openTabCount = close.openTabCount;
    await this.shifts.save(entity);
  }

  public async review(review: IShiftReview): Promise<void> {
    const entity = await this.shifts.findOneByOrFail({ id: review.shiftId });
    entity.reviewedBy = review.reviewedBy;
    entity.reviewedAt = review.reviewedAt;
    if (review.note !== null) entity.note = review.note;
    await this.shifts.save(entity);
  }

  public async liveChecks(shiftId: string): Promise<IShiftCheckRecord[]> {
    const rows = rowsOf(await this.manager.query(LIVE_CHECKS, [shiftId]));
    return rows.map((row) => toCheckRecord(row));
  }

  public async findLiveCheck(shiftId: string, paymentId: string): Promise<IShiftCheckRecord | null> {
    const [row] = rowsOf(await this.manager.query(LIVE_CHECK_OF_PAYMENT, [shiftId, paymentId]));
    return row ? toCheckRecord(row) : null;
  }

  public async insertCheck(check: INewShiftCheck): Promise<void> {
    const entity = this.checks.create({
      shiftId: check.shiftId,
      paymentId: check.paymentId,
      checkedBy: check.checkedBy,
      checkedAt: check.checkedAt,
      note: check.note,
      deletedAt: null,
      deletedBy: null,
    });
    try {
      await this.checks.save(entity);
    } catch (error) {
      if (this.isUniqueViolation(error, 'uq_shift_payment_check_live')) throw new ShiftCheckTakenError();
      throw error;
    }
  }

  public async removeCheck(removal: IShiftCheckRemoval): Promise<void> {
    const entity = await this.checks.findOneByOrFail({ id: removal.checkId });
    entity.deletedAt = removal.deletedAt;
    entity.deletedBy = removal.deletedBy;
    await this.checks.save(entity);
  }

  private firstShift(result: unknown): IShiftRecord | null {
    const [row] = rowsOf(result);
    return row ? toShiftRecord(row) : null;
  }

  private isUniqueViolation(error: unknown, constraint: string): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const driver = error.driverError as { code?: string; constraint?: string };
    return driver.code === '23505' && driver.constraint === constraint;
  }

  private get shifts() {
    return this.manager.getRepository(ShiftEntity);
  }

  private get checks() {
    return this.manager.getRepository(ShiftPaymentCheckEntity);
  }

  private get manager(): EntityManager {
    return this.txHost.tx;
  }
}
