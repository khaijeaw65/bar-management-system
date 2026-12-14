import type { Payment, VisitDetail } from '@bar/contracts';
import { pendingPromptPayParts } from '../../../lib/payments/pending-parts';

const VISIT_ID = 'd0000001-0000-4000-8000-000000000003';
const ATTEMPT_ID = 'f0000001-0000-4000-8000-000000000001';
const NOW = '2026-12-13T13:00:00.000Z';

function makePart(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'p0000001-0000-4000-8000-000000000001',
    attemptId: ATTEMPT_ID,
    visitId: VISIT_ID,
    partNo: 1,
    partCount: 1,
    amount: '1240.00',
    method: 'promptpay',
    status: 'pending',
    confirmedVia: null,
    slipTransRef: null,
    slipAmount: null,
    statusReason: null,
    statusNote: null,
    qrPayload: '000201010211',
    expiresAt: null,
    paidAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: NOW,
    ...overrides,
  };
}

function makeVisit(parts: Payment[]): VisitDetail {
  return {
    id: VISIT_ID,
    tableSeatId: 'e0000001-0000-4000-8000-000000000003',
    seatLabel: 'T3',
    seatKind: 'table',
    state: 'open',
    openedAt: NOW,
    closedAt: null,
    guestLabel: 'คุณเอ',
    openedBy: null,
    openedVia: 'pos',
    orders: [],
    bill: { total: '1240.00', paid: '0.00', remaining: '1240.00', locked: true },
    payments: parts.length > 0 ? [{ attemptId: ATTEMPT_ID, visitId: VISIT_ID, mode: 'merge', total: '1240.00', parts }] : [],
    deposit: null,
  };
}

describe('pendingPromptPayParts (BRIEF-077 AC 2)', () => {
  it('returns 1 offered part for a single pending PromptPay payment', () => {
    const visit = makeVisit([makePart()]);
    const offered = pendingPromptPayParts(visit);
    expect(offered).toHaveLength(1);
    expect(offered[0]?.qrPayload).not.toBeNull();
  });

  it('returns 2 offered parts sorted by partNo', () => {
    const p2 = makePart({ id: 'p0000001-0000-4000-8000-000000000002', partNo: 2, partCount: 2, amount: '620.00' });
    const p1 = makePart({ id: 'p0000001-0000-4000-8000-000000000001', partNo: 1, partCount: 2, amount: '620.00' });
    const offered = pendingPromptPayParts(makeVisit([p2, p1]));
    expect(offered.map((p) => p.partNo)).toEqual([1, 2]);
  });

  it('returns [] when only cash or completed parts exist', () => {
    const cash = makePart({ method: 'cash', qrPayload: null });
    const done = makePart({ id: 'p0000001-0000-4000-8000-000000000002', status: 'completed' });
    expect(pendingPromptPayParts(makeVisit([cash, done]))).toEqual([]);
  });

  it('filters out held deposit parts with qrPayload: null and keeps only the rest part', () => {
    const held = makePart({ id: 'p0000001-0000-4000-8000-000000000001', partNo: 1, partCount: 2, amount: '500.00', qrPayload: null });
    const rest = makePart({ id: 'p0000001-0000-4000-8000-000000000002', partNo: 2, partCount: 2, amount: '740.00', qrPayload: '000201010211' });
    const offered = pendingPromptPayParts(makeVisit([held, rest]));
    expect(offered).toHaveLength(1);
    expect(offered[0]?.id).toBe(rest.id);
    expect(offered[0]?.qrPayload).toBe('000201010211');
  });
});
