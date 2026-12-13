/** The close snapshot (I-2): written once, never updated. */
export interface IShiftTotals {
  transferVerified: string;
  transferManual: string;
  cash: string;
  manualCount: number;
  manualUnchecked: number;
}

export interface IShiftRecord {
  id: string;
  businessDate: string;
  /** Previous shift's `closed_at`, else this shift's `opened_at` (contiguous windows, P-3). */
  windowStart: Date;
  openedAt: Date;
  openedByName: string;
  closedAt: Date | null;
  closedByName: string | null;
  reviewedAt: Date | null;
  reviewedByName: string | null;
  note: string | null;
  /** Null while the shift is open. */
  totals: IShiftTotals | null;
  /** Live visits at close (DR-065); null while open or for a shift closed before the column. */
  openTabCount: number | null;
}

export interface INewShift {
  businessDate: string;
  openedBy: string;
  openedAt: Date;
  note: string | null;
}

export interface IShiftClose {
  shiftId: string;
  closedBy: string;
  closedAt: Date;
  totals: IShiftTotals;
  openTabCount: number;
}

export interface IShiftReview {
  shiftId: string;
  reviewedBy: string;
  reviewedAt: Date;
  /** Null keeps the shift's note (P-8). */
  note: string | null;
}

/** A live tick (DR-059: `deleted_at IS NULL`). */
export interface IShiftCheckRecord {
  id: string;
  paymentId: string;
  checkedByName: string;
  checkedAt: Date;
  note: string | null;
}

export interface INewShiftCheck {
  shiftId: string;
  paymentId: string;
  checkedBy: string;
  checkedAt: Date;
  note: string | null;
}

export interface IShiftCheckRemoval {
  checkId: string;
  deletedBy: string;
  deletedAt: Date;
}

/** `[start, end)` on `payment.paid_at`. */
export interface IShiftWindow {
  start: Date;
  end: Date;
}
