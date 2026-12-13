import type { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import type { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { PaymentRepository } from '../domain/ports/payment.repository.port.js';
import type { IVisitDeposit } from '../domain/ports/visit-deposit.port.js';
import type {
  INewPaymentRefund,
  IPaidPaymentRecord,
  IVisitDepositRecord,
  NewPayment,
  PaymentRecord,
  TodayPaymentRecord,
} from '../domain/payment.types.js';
import { DepositCheckout } from './deposit-checkout.js';
import type { IDepositCheckoutInput } from './deposit-checkout.types.js';
import type { BillSnapshot, CreatePaymentInput } from './payment.types.js';

const NOW = new Date('2026-12-12T14:00:00.000Z');
const DEPOSIT_ID = 'dep-1';

describe('DepositCheckout.lockForCheckout (P-2)', () => {
  it('returns the paid deposit, or null when there is none, it is applied, or it is ฿0', async () => {
    expect((await harness([deposit()]).checkout.lockForCheckout(request()))?.id).toBe(DEPOSIT_ID);
    expect(await harness([]).checkout.lockForCheckout(request())).toBeNull();
    expect(await harness([deposit({ status: 'applied' })]).checkout.lockForCheckout(request())).toBeNull();
    expect(await harness([deposit({ status: 'pending' })]).checkout.lockForCheckout(request())).toBeNull();
    expect(await harness([deposit({ amount: '0.00' })]).checkout.lockForCheckout(request())).toBeNull();
  });

  it('refuses two deposit rows, a stale deposit id and a guest phone', async () => {
    await expectCode(harness([deposit(), deposit({ id: 'dep-2' })]).checkout.lockForCheckout(request()), 'CONFLICT');
    await expectCode(
      harness([deposit({ status: 'applied' })]).checkout.lockForCheckout(request({ reservationPaymentId: DEPOSIT_ID })),
      'DEPOSIT_ALREADY_APPLIED',
    );
    await expectCode(
      harness([deposit()]).checkout.lockForCheckout(request({ reservationPaymentId: 'other' })),
      'DEPOSIT_ALREADY_APPLIED',
    );
    await expectCode(harness([deposit()]).checkout.lockForCheckout(request({ guestSessionId: 'g-1' })), 'DEPOSIT_NEEDS_CASHIER');
    expect(await harness([]).checkout.lockForCheckout(request({ guestSessionId: 'g-1' }))).toBeNull();
  });
});

describe('DepositCheckout.payWhole (deposit ≥ bill)', () => {
  it('writes one completed part with the deposit method, the change, and the applied audit', async () => {
    const h = harness([deposit()]);
    const [part] = await h.checkout.payWhole(wholeInput('450.00', { method: 'cash', note: 'ทอน', amount: '150.00' }));
    expect(h.payments.inserted[0]).toMatchObject({
      amount: '450.00',
      method: 'cash',
      status: 'completed',
      confirmedVia: 'cash',
      paidAt: NOW,
      qrPayload: null,
      reservationPaymentId: DEPOSIT_ID,
    });
    expect(h.payments.refunds).toEqual([{ paymentId: part?.id, amount: '150.00', method: 'cash', note: 'ทอน' }]);
    expect(h.deposits.applied).toEqual([DEPOSIT_ID]);
    expect(h.audits[0]).toMatchObject({
      entity: 'reservation_payment',
      entityId: DEPOSIT_ID,
      action: 'UPDATE',
      changedFields: {
        status: { from: 'paid', to: 'applied' },
        paymentId: { from: null, to: part?.id },
        refundAmount: { from: null, to: '150.00' },
      },
    });
  });

  it('needs no refund for an exact bill and leaves refundAmount out of the audit', async () => {
    const h = harness([deposit()]);
    await h.checkout.payWhole(wholeInput('600.00'));
    expect(h.payments.refunds).toEqual([]);
    expect(h.audits[0]?.changedFields).not.toHaveProperty('refundAmount');
  });

  it('refuses a missing refund (400) and a stale figure (409 BILL_CHANGED) before writing', async () => {
    const missing = harness([deposit()]);
    await expectCode(missing.checkout.payWhole(wholeInput('450.00')), 'VALIDATION_ERROR');
    const stale = harness([deposit()]);
    await expectCode(
      stale.checkout.payWhole(wholeInput('450.00', { method: 'cash', note: 'ทอน', amount: '200.00' })),
      'BILL_CHANGED',
    );
    expect([...missing.payments.inserted, ...stale.payments.inserted]).toEqual([]);
    expect([...missing.deposits.applied, ...stale.deposits.applied]).toEqual([]);
  });
});

describe('DepositCheckout.payHeld (deposit < bill, DR-053)', () => {
  it('holds part 1 pending beside a QR rest and computes the rest', async () => {
    const h = harness([deposit()]);
    const input = wholeInput('2450.00');
    const slot = h.checkout.restSlot(input);
    expect(slot).toMatchObject({ partNo: 2, partCount: 2, amount: '1850.00' });
    const parts = await h.checkout.payHeld({ ...input, rest: rest(slot.attemptId, 'pending') });
    expect(parts.map((part) => [part.partNo, part.status, part.reservationPaymentId])).toEqual([
      [1, 'pending', DEPOSIT_ID],
      [2, 'pending', null],
    ]);
    expect(h.payments.inserted[0]).toMatchObject({ attemptId: slot.attemptId, amount: '600.00', confirmedVia: null });
    expect(h.deposits.applied).toEqual([]);
  });

  it('completes the held part and applies the deposit when the rest is paid at once', async () => {
    const h = harness([deposit({ confirmedVia: 'manual' })]);
    const input = { ...wholeInput('2450.00'), deposit: deposit({ confirmedVia: 'manual' }) };
    const parts = await h.checkout.payHeld({ ...input, rest: rest('att-1', 'completed') });
    expect(parts[0]).toMatchObject({ status: 'completed', confirmedVia: 'manual', paidAt: NOW });
    expect(h.deposits.applied).toEqual([DEPOSIT_ID]);
    expect(h.audits[0]?.changedFields).toEqual({
      status: { from: 'paid', to: 'applied' },
      paymentId: { from: null, to: parts[0]?.id },
    });
  });
});

describe('DepositCheckout paired paths (P-3)', () => {
  it('refuses the held part before any lock', async () => {
    const h = harness([deposit()]);
    h.payments.rows = [held(), restRow()];
    await expectCode(h.checkout.lockPair('part-1'), 'INVALID_STATE_TRANSITION');
    expect(h.payments.attemptLocks).toBe(0);
  });

  it('locks the attempt then the deposit, completes the held part, or releases it with the same reason', async () => {
    const h = harness([deposit()]);
    h.payments.rows = [held(), restRow()];
    const pair = await h.checkout.lockPair('part-2');
    expect(h.payments.attemptLocks).toBe(1);
    expect(pair).toMatchObject({ target: { id: 'part-2' }, held: { id: 'part-1' }, deposit: { id: DEPOSIT_ID } });

    const completed = await h.checkout.completeHeld(pair);
    expect(completed).toMatchObject({ status: 'completed', confirmedVia: 'cash', paidAt: NOW });
    expect(h.deposits.applied).toEqual([DEPOSIT_ID]);

    const released = await harness([deposit()]).checkout.releaseHeld(pair, 'expired');
    expect(released).toMatchObject({ id: 'part-1', status: 'cancelled', statusReason: 'expired' });
  });

  it('refuses to complete when the deposit is no longer paid, and does nothing for an unpaired attempt', async () => {
    const h = harness([deposit({ status: 'refunded' })]);
    h.payments.rows = [held(), restRow()];
    const pair = await h.checkout.lockPair('part-2');
    await expectCode(h.checkout.completeHeld(pair), 'INVALID_STATE_TRANSITION');

    const plain = { target: restRow(), held: null, deposit: null };
    expect(await h.checkout.completeHeld(plain)).toBeNull();
    expect(await h.checkout.releaseHeld(plain, 'staff_cancel')).toBeNull();
  });
});

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  const error: unknown = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(DomainException);
  expect((error as DomainException).code).toBe(code);
}

function harness(rows: IVisitDepositRecord[]): {
  checkout: DepositCheckout;
  payments: MemoryPayments;
  deposits: MemoryDeposits;
  audits: AuditRecord[];
} {
  const payments = new MemoryPayments();
  const deposits = new MemoryDeposits(rows);
  const audits: AuditRecord[] = [];
  const audit = { record: async (input: AuditRecord) => { audits.push(input); } } as unknown as AuditLogService;
  const clock: Clock = { now: () => NOW };
  return { checkout: new DepositCheckout(deposits, payments, audit, clock), payments, deposits, audits };
}

function request(extra: Partial<CreatePaymentInput> = {}): CreatePaymentInput {
  return { visitId: 'visit-1', method: 'cash', ...extra };
}

function deposit(extra: Partial<IVisitDepositRecord> = {}): IVisitDepositRecord {
  return { id: DEPOSIT_ID, amount: '600.00', method: 'cash', confirmedVia: 'cash', status: 'paid', ...extra };
}

function wholeInput(remaining: string, refund?: CreatePaymentInput['refund']): IDepositCheckoutInput {
  const snapshot: BillSnapshot = {
    bill: { total: remaining, paid: '0.00', remaining, locked: false },
    uncoveredOrderIds: ['order-1'],
    deposit: null,
  };
  return { request: request(refund ? { refund } : {}), snapshot, deposit: deposit() };
}

function rest(attemptId: string, status: 'pending' | 'completed'): NewPayment {
  return {
    visitId: 'visit-1',
    attemptId,
    partNo: 2,
    partCount: 2,
    amount: '1850.00',
    method: status === 'pending' ? 'promptpay' : 'cash',
    status,
    confirmedVia: status === 'pending' ? null : 'cash',
    statusReason: null,
    statusNote: null,
    qrPayload: status === 'pending' ? 'QR' : null,
    expiresAt: status === 'pending' ? NOW : null,
    paidAt: status === 'pending' ? null : NOW,
    guestSessionId: null,
  };
}

function record(fields: NewPayment, id: string): PaymentRecord {
  return {
    id,
    attemptId: fields.attemptId,
    visitId: fields.visitId,
    partNo: fields.partNo,
    partCount: fields.partCount,
    amount: fields.amount,
    method: fields.method,
    status: fields.status,
    confirmedVia: fields.confirmedVia,
    slipTransRef: null,
    slipAmount: null,
    statusReason: fields.statusReason,
    statusNote: fields.statusNote,
    qrPayload: fields.qrPayload,
    expiresAt: fields.expiresAt,
    paidAt: fields.paidAt,
    guestSessionId: fields.guestSessionId ?? null,
    reservationPaymentId: fields.reservationPaymentId ?? null,
    createdBy: null,
    updatedBy: null,
    createdAt: NOW,
  };
}

function held(): PaymentRecord {
  return record({ ...rest('att-1', 'pending'), partNo: 1, amount: '600.00', method: 'cash', qrPayload: null, expiresAt: null, reservationPaymentId: DEPOSIT_ID }, 'part-1');
}

function restRow(): PaymentRecord {
  return record(rest('att-1', 'pending'), 'part-2');
}

class MemoryDeposits implements IVisitDeposit {
  public applied: string[] = [];

  public constructor(private readonly rows: IVisitDepositRecord[]) {}

  public async findForVisit(): Promise<IVisitDepositRecord | null> {
    return this.rows[0] ?? null;
  }

  public async lockForVisit(): Promise<IVisitDepositRecord[]> {
    return this.rows;
  }

  public async lockById(id: string): Promise<IVisitDepositRecord | null> {
    return this.rows.find((row) => row.id === id) ?? null;
  }

  public async markApplied(id: string): Promise<void> {
    this.applied.push(id);
  }
}

class MemoryPayments implements PaymentRepository {
  public inserted: NewPayment[] = [];
  public refunds: INewPaymentRefund[] = [];
  public rows: PaymentRecord[] = [];
  public attemptLocks = 0;

  public async insert(payment: NewPayment): Promise<PaymentRecord> {
    this.inserted.push(payment);
    const saved = record(payment, `part-${this.inserted.length}`);
    this.rows.push(saved);
    return saved;
  }

  public async insertRefund(refund: INewPaymentRefund): Promise<void> {
    this.refunds.push(refund);
  }

  public async lockAttemptParts(attemptId: string): Promise<PaymentRecord[]> {
    this.attemptLocks += 1;
    return this.listAttempt(attemptId);
  }

  public async listAttempt(attemptId: string): Promise<PaymentRecord[]> {
    return this.rows.filter((row) => row.attemptId === attemptId);
  }

  public async save(payment: PaymentRecord): Promise<PaymentRecord> {
    this.rows = this.rows.map((row) => (row.id === payment.id ? payment : row));
    return payment;
  }

  public async findById(id: string): Promise<PaymentRecord | null> {
    return this.rows.find((row) => row.id === id) ?? null;
  }

  public async findPendingByVisit(): Promise<PaymentRecord | null> {
    throw new Error('unused');
  }

  public async hasPending(): Promise<boolean> {
    throw new Error('unused');
  }

  public async listByVisit(): Promise<PaymentRecord[]> {
    throw new Error('unused');
  }

  public async coveredOrderIds(): Promise<string[]> {
    throw new Error('unused');
  }

  public async pendingVisitIds(): Promise<string[]> {
    throw new Error('unused');
  }

  public async findToday(): Promise<TodayPaymentRecord[]> {
    throw new Error('unused');
  }

  public async findPaidBetween(): Promise<IPaidPaymentRecord[]> {
    throw new Error('unused');
  }
}
