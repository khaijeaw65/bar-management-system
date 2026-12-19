import React, { type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Payment, VisitDetail } from '@bar/contracts';
import { ApiError } from '../../lib/api/client';
import { verifySlip } from '../../lib/api/payments';
import { getVisit } from '../../lib/api/visits';
import { useSlipScanner } from '../../hooks/useSlipScanner';
import { PERMISSIONS_KEY } from '../../hooks/useMyPermissions';

jest.mock('../../lib/api/payments', () => ({ verifySlip: jest.fn() }));
jest.mock('../../lib/api/visits', () => ({ openVisit: jest.fn(), getVisit: jest.fn() }));

const verifySlipMock = jest.mocked(verifySlip);
const getVisitMock = jest.mocked(getVisit);

const PAYMENT_ID = 'c1000001-0000-4000-8000-000000000001';
const ATTEMPT_ID = 'c2000001-0000-4000-8000-000000000001';
const VISIT_ID = 'aa000000-0000-4000-8000-000000000003';
const NOW = '2026-12-14T04:00:00.000Z';
const BODY = { payload: '0041000600000101030040220014999999999999' };

function makePart(overrides: Partial<Payment> = {}): Payment {
  return {
    id: PAYMENT_ID,
    attemptId: ATTEMPT_ID,
    visitId: VISIT_ID,
    partNo: 1,
    partCount: 1,
    amount: '1.00',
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
    bill: { total: '1.00', paid: '0.00', remaining: '1.00', locked: true },
    payments: [{ attemptId: ATTEMPT_ID, visitId: VISIT_ID, mode: 'merge', total: '1.00', parts }],
    deposit: null,
  };
}

async function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = await renderHook(() => useSlipScanner(PAYMENT_ID, VISIT_ID), { wrapper });
  return { hook, invalidate };
}

function resultTitle(phase: ReturnType<typeof useSlipScanner>['phase']): string {
  if (phase.kind !== 'result') throw new Error(`expected a result phase, got ${phase.kind}`);
  return phase.outcome.title;
}

describe('useSlipScanner — lost response and permission rows (brief §2)', () => {
  beforeEach(() => {
    verifySlipMock.mockReset();
    getVisitMock.mockReset();
  });

  it('409 and the visit re-read fails → network row; "ลองอีกครั้ง" resends the same body', async () => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(409, 'INVALID_STATE_TRANSITION', 'state'));
    getVisitMock.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'timeout'));
    const { hook } = await setup();

    await act(async () => {
      await hook.result.current.send(BODY);
    });
    expect(resultTitle(hook.result.current.phase)).toBe('ตรวจสลิปไม่สำเร็จ ลองอีกครั้ง');

    verifySlipMock.mockRejectedValueOnce(new ApiError(409, 'INVALID_STATE_TRANSITION', 'state'));
    getVisitMock.mockResolvedValueOnce(makeVisit([makePart({ status: 'completed', confirmedVia: 'slip_verify' })]));
    await act(async () => {
      hook.result.current.retry();
    });

    expect(verifySlipMock).toHaveBeenCalledTimes(2);
    expect(verifySlipMock).toHaveBeenNthCalledWith(2, PAYMENT_ID, BODY);
    expect(getVisitMock).toHaveBeenCalledTimes(2);
    expect(hook.result.current.phase.kind).toBe('done');
  });

  it('409 and the re-read shows the part not confirmed by slip → the "ชำระแล้วหรือถูกยกเลิก" row', async () => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(409, 'INVALID_STATE_TRANSITION', 'state'));
    getVisitMock.mockResolvedValueOnce(makeVisit([makePart({ status: 'completed', confirmedVia: 'manual' })]));
    const { hook } = await setup();

    await act(async () => {
      await hook.result.current.send(BODY);
    });

    expect(resultTitle(hook.result.current.phase)).toBe('รายการนี้ชำระแล้วหรือถูกยกเลิก — ดูที่ POS');
  });

  it('403 FORBIDDEN → the no-permission row and a /me/permissions refetch', async () => {
    verifySlipMock.mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', 'forbidden'));
    const { hook, invalidate } = await setup();

    await act(async () => {
      await hook.result.current.send(BODY);
    });

    expect(resultTitle(hook.result.current.phase)).toBe('บัญชีนี้ไม่มีสิทธิ์รับชำระ');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PERMISSIONS_KEY });
    expect(getVisitMock).not.toHaveBeenCalled();
  });
});
