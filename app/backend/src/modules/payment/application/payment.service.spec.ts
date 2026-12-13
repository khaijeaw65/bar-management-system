import { TransactionHost } from '@nestjs-cls/transactional';
import type { Queue } from 'bullmq';
import type { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import type { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { PaymentConfigService } from '../../../providers/config/payment/config.service.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import type { TableSeatService } from '../../venue/application/table-seat.service.js';
import type { VenueSettingsService } from '../../venue/application/venue-settings.service.js';
import type { VisitService } from '../../venue/application/visit.service.js';
import type { PaymentRepository } from '../domain/ports/payment.repository.port.js';
import type { IVisitDeposit } from '../domain/ports/visit-deposit.port.js';
import type { ISlipLedger, SpentSlip } from '../domain/ports/slip-ledger.port.js';
import type { SlipVerifier, SlipVerifyResult } from '../domain/ports/slip-verifier.port.js';
import type { IPaidPaymentRecord, PaymentRecord, TodayPaymentRecord } from '../domain/payment.types.js';
import { BillService } from './bill.service.js';
import { DepositCheckout } from './deposit-checkout.js';
import { PaymentService } from './payment.service.js';

const at = new Date('2026-10-19T12:00:00.000Z');

describe('PaymentService expiry clock', () => {
  beforeAll(() => {
    new TransactionHost({
      wrapWithTransaction: async (_options: unknown, fn: () => Promise<unknown>) => fn(),
      getFallbackInstance: () => ({}),
    } as never);
  });

  it('leaves a pending payment alone before expiresAt and emits nothing', async () => {
    const harness = harnessOf(pending(new Date('2026-10-19T12:15:00.000Z')));
    await harness.service.expire('pay-1');
    expect(harness.repo.row?.status).toBe('pending');
    expect(harness.events).toEqual([]);
  });

  it('cancels a due pending payment once and emits expired', async () => {
    const harness = harnessOf(pending(at));
    await harness.service.expire('pay-1');
    expect(harness.repo.row).toMatchObject({ status: 'cancelled', statusReason: 'expired' });
    expect(harness.events).toHaveLength(1);
    expect(harness.events[0]).toMatchObject({ paymentId: 'pay-1', status: 'cancelled', statusReason: 'expired' });
  });

  it('pings the phones and clears the transfer bell only once the payment leaves pending', async () => {
    const calls: string[] = [];
    const harness = harnessOf(pending(at));
    const wired = new PaymentService(
      harness.repo,
      new FixedClock(at),
      {} as Queue,
      {} as VisitService,
      {} as BillService,
      {} as VenueSettingsService,
      { clearTransferCall: async (id: string) => { calls.push(`clear:${id}`); } } as unknown as TableSeatService,
      { emitToStaff: () => undefined, emitTabChanged: (id: string) => { calls.push(`tab:${id}`); } } as unknown as NotificationsService,
      { qrTtlSeconds: 900 } as PaymentConfigService,
      { verify: async () => ({ kind: 'unavailable' }) },
      { record: async () => undefined } as unknown as AuditLogService,
      new MemoryLedger(),
      depositsFor(harness.repo),
    );
    await wired.expire('pay-1');
    expect(calls).toEqual(['tab:visit-1', 'clear:visit-1']);
  });

  it('ignores a payment that is already settled', async () => {
    const row = pending(at);
    row.status = 'completed';
    const harness = harnessOf(row);
    await harness.service.expire('pay-1');
    expect(harness.repo.row?.status).toBe('completed');
    expect(harness.events).toEqual([]);
  });
});

describe('PaymentService verifySlip', () => {
  beforeAll(() => {
    new TransactionHost({
      wrapWithTransaction: async (_options: unknown, fn: () => Promise<unknown>) => fn(),
      getFallbackInstance: () => ({}),
    } as never);
  });

  it('completes a matched slip, drops the expiry job, and emits once', async () => {
    const harness = verifyHarness(slipBill());
    harness.slips.next = verified('REF-1', '1305.00', 'matched');
    const payment = await harness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } });
    expect(payment).toMatchObject({
      status: 'completed',
      confirmedVia: 'slip_verify',
      slipAmount: '1305.00',
      slipTransRef: 'REF-1',
    });
    expect(harness.removed).toEqual(['pay-1']);
    expect(harness.events).toHaveLength(1);
    expect(harness.audits).toEqual([]);
  });

  it('rejects a short amount and keeps the payment pending', async () => {
    const harness = verifyHarness(slipBill());
    harness.slips.next = verified('REF-2', '1200.00', 'matched');
    await expect(harness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } })).rejects.toMatchObject({
      code: 'SLIP_AMOUNT_SHORT',
    });
    expect(harness.repo.row?.status).toBe('pending');
    expect(harness.audits[0]?.changedFields).toMatchObject({
      reason: { to: 'SLIP_AMOUNT_SHORT' },
      transRef: { to: 'REF-2' },
      amount: { to: '1200.00' },
    });
  });

  it('maps receiver, invalid, pending, and unavailable without storing names', async () => {
    const cases: Array<{ next: SlipVerifyResult; code: string; status: number }> = [
      { next: verified('REF', '1305.00', 'not_matched'), code: 'SLIP_WRONG_RECEIVER', status: 422 },
      { next: verified('REF', '1305.00', 'unknown'), code: 'SLIP_RECEIVER_UNCLEAR', status: 422 },
      { next: { kind: 'invalid' }, code: 'SLIP_INVALID', status: 422 },
      { next: { kind: 'pending' }, code: 'SLIP_PENDING', status: 409 },
      { next: { kind: 'unavailable' }, code: 'SLIP_SERVICE_UNAVAILABLE', status: 503 },
    ];
    for (const item of cases) {
      const harness = verifyHarness(slipBill());
      harness.slips.next = item.next;
      const error = await harness.service.verifySlip({ paymentId: 'pay-1', slip: { image: 'abc' } }).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(DomainException);
      const rejected = error as DomainException;
      expect(rejected.code).toBe(item.code);
      expect(rejected.getStatus()).toBe(item.status);
      expect(harness.repo.row?.status).toBe('pending');
      expect(JSON.stringify(harness.audits)).not.toMatch(/sender|receiver|นาย/);
    }
  });

  it('does not call the verifier for cash or a payment that is no longer pending', async () => {
    const cash = pending(at);
    cash.method = 'cash';
    const cashHarness = verifyHarness(cash);
    await expect(cashHarness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } })).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
    });
    expect(cashHarness.slips.calls).toBe(0);

    const done = pending(at);
    done.status = 'completed';
    const doneHarness = verifyHarness(done);
    await expect(doneHarness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } })).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
    });
    expect(doneHarness.slips.calls).toBe(0);
    expect(doneHarness.audits).toEqual([]);
  });

  it('audits a reused slip and leaves this payment pending', async () => {
    const harness = verifyHarness(slipBill());
    harness.slips.next = verified('REF-USED', '1305.00', 'matched');
    harness.repo.failSave = new DomainException('SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว', 409);
    await expect(harness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } })).rejects.toMatchObject({
      code: 'SLIP_ALREADY_USED',
    });
    expect(harness.repo.row?.status).toBe('pending');
    expect(harness.audits).toHaveLength(1);
  });

  it('spends the slip once in the ledger, for this bill, before the bill is saved', async () => {
    const harness = verifyHarness(slipBill());
    harness.slips.next = verified('REF-LEDGER', '1305.00', 'matched');
    await harness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } });
    expect(harness.ledger.spent).toEqual([
      { transRef: 'REF-LEDGER', ownerType: 'payment', ownerId: 'pay-1', billStatus: 'pending' },
    ]);
    expect(harness.repo.row?.status).toBe('completed');
  });

  it('does not spend a slip that fails the receiver or amount check', async () => {
    const cases = [
      verified('REF-NO', '1305.00', 'not_matched'),
      verified('REF-UNCLEAR', '1305.00', 'unknown'),
      verified('REF-SHORT', '1200.00', 'matched'),
    ];
    for (const next of cases) {
      const harness = verifyHarness(slipBill());
      harness.slips.next = next;
      await expect(harness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } })).rejects.toBeInstanceOf(
        DomainException,
      );
      expect(harness.ledger.spent).toEqual([]);
    }
  });

  it('leaves the bill unsaved and audits one REJECT when the ledger says the slip is spent', async () => {
    const harness = verifyHarness(slipBill());
    harness.slips.next = verified('REF-TAKEN', '1305.00', 'matched');
    harness.ledger.failSpend = new DomainException('SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว', 409);
    await expect(harness.service.verifySlip({ paymentId: 'pay-1', slip: { payload: 'QR' } })).rejects.toMatchObject({
      code: 'SLIP_ALREADY_USED',
    });
    expect(harness.repo.row?.status).toBe('pending');
    expect(harness.removed).toEqual([]);
    expect(harness.events).toEqual([]);
    expect(harness.audits).toHaveLength(1);
    expect(harness.audits[0]).toMatchObject({
      entity: 'payment',
      entityId: 'pay-1',
      action: 'REJECT',
      changedFields: { reason: { to: 'SLIP_ALREADY_USED' }, transRef: { to: 'REF-TAKEN' } },
    });
  });
});

describe('PaymentService getToday', () => {
  it('computes summary metrics and maps items', async () => {
    const repo = new MemoryPayments(null);
    repo.todayRows = [
      {
        id: 'pay-1',
        visitId: 'visit-1',
        seatLabel: 'T1',
        partNo: 1,
        partCount: 1,
        amount: '840.00',
        method: 'promptpay',
        status: 'completed',
        confirmedVia: 'webhook',
        slipTransRef: 'TR1',
        statusReason: null,
        paidAt: new Date('2026-11-02T13:00:00.000Z'),
        createdAt: new Date('2026-11-02T12:50:00.000Z'),
      },
      {
        id: 'pay-2',
        visitId: 'visit-2',
        seatLabel: 'T2',
        partNo: 1,
        partCount: 1,
        amount: '400.00',
        method: 'cash',
        status: 'completed',
        confirmedVia: 'cash',
        slipTransRef: null,
        statusReason: null,
        paidAt: new Date('2026-11-02T14:00:00.000Z'),
        createdAt: new Date('2026-11-02T13:55:00.000Z'),
      },
      {
        id: 'pay-3',
        visitId: 'visit-3',
        seatLabel: 'Bar 1',
        partNo: 1,
        partCount: 1,
        amount: '200.00',
        method: 'promptpay',
        status: 'pending',
        confirmedVia: null,
        slipTransRef: null,
        statusReason: null,
        paidAt: null,
        createdAt: new Date('2026-11-02T14:30:00.000Z'),
      },
      {
        id: 'pay-4',
        visitId: 'visit-4',
        seatLabel: 'T3',
        partNo: 1,
        partCount: 1,
        amount: '150.00',
        method: 'promptpay',
        status: 'cancelled',
        confirmedVia: null,
        slipTransRef: null,
        statusReason: 'staff_cancel',
        paidAt: null,
        createdAt: new Date('2026-11-02T14:10:00.000Z'),
      },
    ];

    const venues = {
      businessDayRule: async () => ({ cutoff: '06:00', previous: null }),
    } as unknown as VenueSettingsService;

    const clock = new FixedClock(new Date('2026-11-02T15:00:00.000Z'));
    const service = new PaymentService(
      repo,
      clock,
      {} as Queue,
      {} as VisitService,
      {} as BillService,
      venues,
      {} as TableSeatService,
      {} as NotificationsService,
      {} as PaymentConfigService,
      {} as SlipVerifier,
      {} as AuditLogService,
      new MemoryLedger(),
      {} as DepositCheckout,
    );

    const result = await service.getToday();
    expect(result.businessDate).toBe('2026-11-02');
    expect(result.summary).toEqual({
      totalRevenue: '1240.00',
      promptpayTotal: '840.00',
      cashTotal: '400.00',
      completedCount: 2,
      pendingCount: 1,
      cancelledCount: 1,
    });
    expect(result.items).toHaveLength(4);
    expect(result.items[0]).toMatchObject({
      id: 'pay-1',
      seatLabel: 'T1',
      amount: '840.00',
      method: 'promptpay',
      status: 'completed',
    });
  });

  it('returns zero totals when there are no payments', async () => {
    const repo = new MemoryPayments(null);
    repo.todayRows = [];
    const venues = {
      businessDayRule: async () => ({ cutoff: '06:00', previous: null }),
    } as unknown as VenueSettingsService;

    const clock = new FixedClock(new Date('2026-11-02T15:00:00.000Z'));
    const service = new PaymentService(
      repo,
      clock,
      {} as Queue,
      {} as VisitService,
      {} as BillService,
      venues,
      {} as TableSeatService,
      {} as NotificationsService,
      {} as PaymentConfigService,
      {} as SlipVerifier,
      {} as AuditLogService,
      new MemoryLedger(),
      {} as DepositCheckout,
    );

    const result = await service.getToday();
    expect(result.summary).toEqual({
      totalRevenue: '0.00',
      promptpayTotal: '0.00',
      cashTotal: '0.00',
      completedCount: 0,
      pendingCount: 0,
      cancelledCount: 0,
    });
    expect(result.items).toEqual([]);
  });
});

function harnessOf(row: PaymentRecord): { service: PaymentService; repo: MemoryPayments; events: unknown[] } {
  const repo = new MemoryPayments(row);
  const events: unknown[] = [];
  const notifications = {
    emitToStaff: (_event: string, payload: unknown) => {
      events.push(payload);
    },
    emitTabChanged: () => undefined,
  };
  const service = new PaymentService(
    repo,
    new FixedClock(at),
    {} as Queue,
    {} as VisitService,
    {} as BillService,
    {} as VenueSettingsService,
    { clearTransferCall: async () => undefined } as unknown as TableSeatService,
    notifications as unknown as NotificationsService,
    { qrTtlSeconds: 900 } as PaymentConfigService,
    { verify: async () => ({ kind: 'unavailable' }) },
    { record: async () => undefined } as unknown as AuditLogService,
    new MemoryLedger(),
    depositsFor(repo),
  );
  return { service, repo, events };
}

function slipBill(): PaymentRecord {
  return { ...pending(at), amount: '1305.00' };
}

function pending(expiresAt: Date): PaymentRecord {
  return {
    id: 'pay-1',
    attemptId: 'attempt-1',
    visitId: 'visit-1',
    partNo: 1,
    partCount: 1,
    amount: '10.00',
    method: 'promptpay',
    status: 'pending',
    confirmedVia: null,
    slipTransRef: null,
    slipAmount: null,
    statusReason: null,
    statusNote: null,
    qrPayload: 'payload',
    expiresAt,
    paidAt: null,
    guestSessionId: null,
    reservationPaymentId: null,
    createdBy: null,
    updatedBy: null,
    createdAt: at,
  };
}

class FixedClock implements Clock {
  public constructor(private readonly at: Date) {}

  public now(): Date {
    return this.at;
  }
}

function verifyHarness(row: PaymentRecord): {
  service: PaymentService;
  repo: MemoryPayments;
  slips: ScriptedSlips;
  ledger: MemoryLedger;
  events: unknown[];
  audits: AuditRecord[];
  removed: string[];
} {
  const repo = new MemoryPayments(row);
  const slips = new ScriptedSlips();
  const ledger = new MemoryLedger(repo);
  const events: unknown[] = [];
  const audits: AuditRecord[] = [];
  const removed: string[] = [];
  const queue = {
    getJob: async (id: string) => ({
      remove: async () => {
        removed.push(id);
      },
    }),
  };
  const service = new PaymentService(
    repo,
    new FixedClock(at),
    queue as unknown as Queue,
    {} as VisitService,
    {} as BillService,
    {} as VenueSettingsService,
    { clearTransferCall: async () => undefined } as unknown as TableSeatService,
    {
      emitToStaff: (_event: string, payload: unknown) => {
        events.push(payload);
      },
      emitTabChanged: () => undefined,
    } as unknown as NotificationsService,
    { qrTtlSeconds: 900 } as PaymentConfigService,
    slips,
    { record: async (input: AuditRecord) => { audits.push(input); } } as unknown as AuditLogService,
    ledger,
    depositsFor(repo),
  );
  return { service, repo, slips, ledger, events, audits, removed };
}

function verified(
  transRef: string,
  amount: string,
  receiverMatch: 'matched' | 'not_matched' | 'unknown',
): SlipVerifyResult {
  return { kind: 'verified', transRef, amount, receiverMatch };
}

class ScriptedSlips implements SlipVerifier {
  public next: SlipVerifyResult = { kind: 'unavailable' };
  public calls = 0;

  public async verify(): Promise<SlipVerifyResult> {
    this.calls += 1;
    return this.next;
  }
}

/** Records each spent slip with the bill status at that moment, so a test can see the spend came before the save. */
class MemoryLedger implements ISlipLedger {
  public spent: Array<SpentSlip & { billStatus: string | null }> = [];
  public failSpend: Error | null = null;

  public constructor(private readonly repo: MemoryPayments | null = null) {}

  public async spend(slip: SpentSlip): Promise<void> {
    if (this.failSpend) throw this.failSpend;
    this.spent.push({ ...slip, billStatus: this.repo?.row?.status ?? null });
  }
}

class MemoryPayments implements PaymentRepository {
  public failSave: Error | null = null;

  public constructor(public row: PaymentRecord | null) {}

  public async lockAttemptParts(): Promise<PaymentRecord[]> {
    return this.row ? [{ ...this.row }] : [];
  }

  public async listAttempt(): Promise<PaymentRecord[]> {
    return this.row ? [{ ...this.row }] : [];
  }

  public async insertRefund(): Promise<void> {
    throw new Error('unused');
  }

  public async save(payment: PaymentRecord): Promise<PaymentRecord> {
    if (this.failSave) throw this.failSave;
    this.row = { ...payment };
    return this.row;
  }

  public async insert(): Promise<PaymentRecord> {
    throw new Error('unused');
  }

  public async findById(): Promise<PaymentRecord | null> {
    return this.row;
  }

  public async findPendingByVisit(): Promise<PaymentRecord | null> {
    return null;
  }

  public async hasPending(): Promise<boolean> {
    return false;
  }

  public async listByVisit(): Promise<PaymentRecord[]> {
    return [];
  }

  public async coveredOrderIds(): Promise<string[]> {
    return [];
  }

  public async pendingVisitIds(): Promise<string[]> {
    return [];
  }

  public todayRows: TodayPaymentRecord[] = [];

  public async findToday(): Promise<TodayPaymentRecord[]> {
    return this.todayRows;
  }

  public async findPaidBetween(): Promise<IPaidPaymentRecord[]> {
    throw new Error('unused');
  }
}

/** A visit with no booking deposit: the paired paths fall through to today's behaviour. */
function depositsFor(repo: MemoryPayments): DepositCheckout {
  const none: IVisitDeposit = {
    findForVisit: async () => null,
    lockForVisit: async () => [],
    lockById: async () => null,
    markApplied: async () => undefined,
  };
  return new DepositCheckout(none, repo, {} as AuditLogService, new FixedClock(at));
}
