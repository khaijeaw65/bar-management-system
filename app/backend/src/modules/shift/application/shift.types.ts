import type { HandConfirmedItem, RestockChecklistResult, ShiftDetail } from '@bar/contracts';
import type { IPaidPaymentRecord } from '../../payment/domain/payment.types.js';
import type { IShiftRecord, IShiftTotals } from '../domain/shift.types.js';

export interface IOpenShiftInput {
  staffId: string;
  note: string | null;
}

export interface ICheckPaymentInput {
  paymentId: string;
  staffId: string;
  note: string | null;
}

export interface IUncheckPaymentInput {
  paymentId: string;
  staffId: string;
}

export interface IReviewShiftInput {
  shiftId: string;
  staffId: string;
  note: string | null;
}

/** Totals and hand-confirmed list from one window read and one tick read. */
export interface IShiftMoney {
  totals: IShiftTotals;
  handConfirmed: HandConfirmedItem[];
  /** Completed payments no bucket takes (`confirmed_via` NULL) — logged after commit, never summed (P-3). */
  unclassifiedIds: string[];
}

/** The close answer plus what the public method logs once the transaction has committed. */
export interface IClosedShift {
  detail: ShiftDetail;
  unclassifiedIds: string[];
}

/** The open shift, locked, and the hand-confirmed payment a tick targets, read under that lock. */
export interface ILockedTarget {
  shift: IShiftRecord;
  payment: IPaidPaymentRecord;
  now: Date;
}

/** The checklist answer plus what the public method logs once the transaction has committed. */
export interface ISentRestock {
  shiftId: string;
  result: RestockChecklistResult;
}
