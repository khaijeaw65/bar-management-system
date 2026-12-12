import type {
  INewShift,
  INewShiftCheck,
  IShiftCheckRecord,
  IShiftCheckRemoval,
  IShiftClose,
  IShiftRecord,
  IShiftReview,
} from '../shift.types.js';

export abstract class IShiftRepository {
  /** Throws `ShiftAlreadyOpenError` when another shift is open (I-1). */
  public abstract insert(shift: INewShift): Promise<string>;
  public abstract findById(id: string): Promise<IShiftRecord | null>;
  public abstract findOpen(): Promise<IShiftRecord | null>;
  /** `FOR UPDATE` on the open row: check, un-check and close serialize here (P-5). */
  public abstract lockOpen(): Promise<IShiftRecord | null>;
  public abstract lockById(id: string): Promise<IShiftRecord | null>;
  /** Shifts whose business date is in `[from, to]`, newest `opened_at` first. */
  public abstract listByBusinessDate(from: string, to: string): Promise<IShiftRecord[]>;
  public abstract close(close: IShiftClose): Promise<void>;
  public abstract review(review: IShiftReview): Promise<void>;
  public abstract liveChecks(shiftId: string): Promise<IShiftCheckRecord[]>;
  public abstract findLiveCheck(shiftId: string, paymentId: string): Promise<IShiftCheckRecord | null>;
  /** Throws `ShiftCheckTakenError` when the payment already has a live tick. */
  public abstract insertCheck(check: INewShiftCheck): Promise<void>;
  public abstract removeCheck(removal: IShiftCheckRemoval): Promise<void>;
}
