import { QueryFailedError } from 'typeorm';
import {
  buildReceiptListSql,
  HAS_LATER_ACTIVE_RECEIPT_SQL,
  isReceiptClientKeyCollision,
  RECEIPT_CLIENT_KEY_INDEX,
  RECEIPT_COUNTS_SQL,
  RECEIPT_HEADER_SELECT,
} from './receipt.sql.js';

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

describe('receipt SQL builders (BRIEF-104 P-6, P-9, P-13)', () => {
  it('selects cancelled_at in RECEIPT_HEADER_SELECT and checks later active receipts in SQL', () => {
    expect(RECEIPT_HEADER_SELECT).toContain('r.cancelled_at AS "cancelledAt"');
    expect(HAS_LATER_ACTIVE_RECEIPT_SQL).toContain('r.id <> $1');
    expect(HAS_LATER_ACTIVE_RECEIPT_SQL).toContain('r.cancelled_at IS NULL');
    expect(HAS_LATER_ACTIVE_RECEIPT_SQL).toContain('r.received_at >=');
    expect(RECEIPT_COUNTS_SQL).toContain("NOW() AT TIME ZONE 'Asia/Bangkok'");
    expect(RECEIPT_COUNTS_SQL).toContain('paid = false AND cancelled_at IS NULL');
  });

  it('builds list SQL with paid, Bangkok date range, cursor, newest-first order, and limit + 1', () => {
    const unfiltered = buildReceiptListSql({ limit: 50 });
    expect(unfiltered.sql).not.toContain('WHERE');
    expect(unfiltered.sql).toContain('ORDER BY r.received_at DESC, r.id DESC LIMIT $1');
    expect(unfiltered.params).toEqual([51]);

    const filtered = buildReceiptListSql({
      paid: 'false',
      from: '2026-12-01',
      to: '2026-12-02',
      cursor: '11111111-1111-4111-8111-111111111111',
      limit: 2,
    });
    expect(filtered.sql).toContain('r.paid = $1 AND r.cancelled_at IS NULL');
    expect(filtered.sql).toContain("(r.received_at AT TIME ZONE 'Asia/Bangkok')::date >= $2::date");
    expect(filtered.sql).toContain("(r.received_at AT TIME ZONE 'Asia/Bangkok')::date <= $3::date");
    expect(filtered.sql).toContain('(r.received_at, r.id) <');
    expect(filtered.sql).toContain('LIMIT $5');
    expect(filtered.params).toEqual([
      false,
      '2026-12-01',
      '2026-12-02',
      '11111111-1111-4111-8111-111111111111',
      3,
    ]);
  });
});
