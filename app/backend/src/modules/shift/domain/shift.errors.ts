/** 23505 on `uq_shift_one_open` (I-1). */
export class ShiftAlreadyOpenError extends Error {
  public constructor(message = 'A shift is already open') {
    super(message);
  }
}

/** 23505 on `uq_shift_payment_check_live`: the payment already has a live tick. */
export class ShiftCheckTakenError extends Error {
  public constructor(message = 'The payment already has a live tick') {
    super(message);
  }
}
