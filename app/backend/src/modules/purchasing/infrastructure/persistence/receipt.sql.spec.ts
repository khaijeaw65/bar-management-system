import { QueryFailedError } from 'typeorm';
import { isReceiptClientKeyCollision, RECEIPT_CLIENT_KEY_INDEX } from './receipt.sql.js';

describe('isReceiptClientKeyCollision', () => {
  it('returns true for Postgres 23505 on stock_receipt_client_key_key', () => {
    const error = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('dup'), { code: '23505', constraint: RECEIPT_CLIENT_KEY_INDEX }),
    );
    expect(isReceiptClientKeyCollision(error)).toBe(true);
  });

  it('returns false for other constraints, other codes, or non-QueryFailedError errors', () => {
    const otherConstraint = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('dup'), { code: '23505', constraint: 'stock_receipt_line_receipt_id_line_no_key' }),
    );
    const otherCode = new QueryFailedError(
      'INSERT',
      [],
      Object.assign(new Error('fk'), { code: '23503', constraint: RECEIPT_CLIENT_KEY_INDEX }),
    );
    expect(isReceiptClientKeyCollision(otherConstraint)).toBe(false);
    expect(isReceiptClientKeyCollision(otherCode)).toBe(false);
    expect(isReceiptClientKeyCollision(new Error('boom'))).toBe(false);
  });
});
