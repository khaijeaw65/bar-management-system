import { PaymentSchema, VisitDetailSchema } from '@bar/contracts';
import { verifyMockSlip, setMockSlipOutcome } from '../../mocks/payments';
import { getMockVisit } from '../../mocks/tables';

// brief §2 *Mock mode* + mobile.md Mocks: the slip fixtures must match the contracts, or mock mode shows shapes
// the real API never sends.
describe('slip mock fixtures (BRIEF-077)', () => {
  afterEach(() => setMockSlipOutcome(null));

  it('getMockVisit returns a VisitDetail with an offered PromptPay part', async () => {
    const visit = await getMockVisit('d0000001-0000-4000-8000-000000000003');
    const parsed = VisitDetailSchema.safeParse(visit);
    expect(parsed.error?.issues ?? []).toEqual([]);
    const parts = visit.payments.flatMap((attempt) => attempt.parts);
    expect(parts.some((part) => part.method === 'promptpay' && part.status === 'pending' && part.qrPayload !== null)).toBe(true);
  });

  it('verifyMockSlip returns a Payment completed by slip', async () => {
    const payment = await verifyMockSlip('c1000001-0000-4000-8000-000000000001', { payload: '0041000600000101' });
    const parsed = PaymentSchema.safeParse(payment);
    expect(parsed.error?.issues ?? []).toEqual([]);
    expect(payment).toMatchObject({ status: 'completed', confirmedVia: 'slip_verify' });
  });
});
