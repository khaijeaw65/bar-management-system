/** Thrown when INSERT stock_receipt hits 23505 on stock_receipt_client_key_key (BRIEF-098 P-9, TX-3). */
export class ReceiptKeyTakenError extends Error {
  public constructor(public readonly clientKey: string) {
    super(`Receipt clientKey already taken: ${clientKey}`);
    this.name = 'ReceiptKeyTakenError';
  }
}

/** Thrown when GET /purchasing/receipts receives a cursor UUID that does not exist (BRIEF-104 P-6). */
export class InvalidReceiptCursorError extends Error {
  public constructor(message = 'Unknown receipt cursor') {
    super(message);
    this.name = 'InvalidReceiptCursorError';
  }
}
