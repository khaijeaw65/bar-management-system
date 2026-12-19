import type { Payment, VerifySlip } from '@bar/contracts';
import { ApiError } from '../lib/api/client';

let mockOutcome: string | null = null;

export function setMockSlipOutcome(code: string | null): void {
  mockOutcome = code;
}

export async function verifyMockSlip(paymentId: string, _body: VerifySlip): Promise<Payment> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (mockOutcome) {
    throw new ApiError(422, mockOutcome, 'Mock slip outcome');
  }
  return {
    id: paymentId,
    attemptId: 'f0000001-0000-4000-8000-000000000001',
    visitId: 'd0000001-0000-4000-8000-000000000003',
    partNo: 1,
    partCount: 1,
    amount: '1240.00',
    method: 'promptpay',
    status: 'completed',
    confirmedVia: 'slip_verify',
    slipTransRef: null,
    slipAmount: '1240.00',
    statusReason: null,
    statusNote: null,
    qrPayload: '000201010211',
    expiresAt: null,
    paidAt: '2026-12-13T13:00:00.000Z',
    createdBy: null,
    updatedBy: null,
    createdAt: '2026-12-13T13:00:00.000Z',
  };
}
