import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { ReservationPaymentKind, ReservationStatus } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { ISlipLedger, type SpentSlip } from '../../payment/domain/ports/slip-ledger.port.js';
import {
  SlipVerifier,
  type SlipCheck,
  type SlipVerifyContext,
  type SlipVerifyResult,
} from '../../payment/domain/ports/slip-verifier.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type {
  ILockedReservation,
  INewReservationPayment,
  IReservationPaymentForPay,
  IReservationPaymentRecord,
} from '../domain/reservations.types.js';
import { ReservationSlipCompleter } from './reservation-slip-completer.js';
import { ReservationSlipService } from './reservation-slip.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nestjs-cls/transactional')>()),
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const NOW = new Date('2027-01-15T13:00:00.000Z');

class FixedClock extends Clock {
  public now(): Date {
    return NOW;
  }
}

class MemoryReservationRepo extends IReservationRepository {
  public readonly statusById = new Map<string, ReservationStatus>();
  public readonly order: string[] = [];

  public add(id: string, status: ReservationStatus): void {
    this.statusById.set(id, status);
  }

  public async lockById(id: string): Promise<ILockedReservation | null> {
    this.order.push(`lock:reservation:${id}`);
    const status = this.statusById.get(id);
    if (!status) return null;
    return {
      id,
      scope: 'seats',
      status,
      startsAt: NOW,
      releaseAt: null,
      endsAt: null,
      guestName: 'คุณเอ',
      headcount: 4,
      seatIds: [],
    };
  }

  public async list(): Promise<never> {
    throw new Error('unused');
  }
  public async findById(): Promise<never> {
    throw new Error('unused');
  }
  public async findSeats(): Promise<never> {
    throw new Error('unused');
  }
  public async insert(): Promise<never> {
    throw new Error('unused');
  }
  public async insertRequest(): Promise<never> {
    throw new Error('unused');
  }
  public async confirmSeats(): Promise<never> {
    throw new Error('unused');
  }
  public async markBookedWholeBar(): Promise<never> {
    throw new Error('unused');
  }
  public async markDeclined(): Promise<never> {
    throw new Error('unused');
  }
  public async update(): Promise<never> {
    throw new Error('unused');
  }
  public async saveReleaseAt(): Promise<never> {
    throw new Error('unused');
  }
  public async markCancelled(): Promise<never> {
    throw new Error('unused');
  }
  public async markArrived(): Promise<never> {
    throw new Error('unused');
  }
  public async overlapsWholeBar(): Promise<never> {
    throw new Error('unused');
  }
  public async findOverlapping(): Promise<never> {
    throw new Error('unused');
  }
  public async findPhonesDueForPurge(): Promise<never> {
    throw new Error('unused');
  }
  public async clearPhones(): Promise<never> {
    throw new Error('unused');
  }
  public async overlapsPublishedTicketedEvent(): Promise<never> {
    throw new Error('unused');
  }
}

class MemoryPaymentRepo extends IReservationPaymentRepository {
  public readonly rows = new Map<string, IReservationPaymentRecord>();

  public constructor(private readonly reservations: MemoryReservationRepo) {
    super();
  }

  public add(row: IReservationPaymentRecord): void {
    this.rows.set(`${row.reservationId}:${row.kind}`, { ...row });
  }

  public get(reservationId: string, kind: ReservationPaymentKind): IReservationPaymentRecord | undefined {
    return this.rows.get(`${reservationId}:${kind}`);
  }

  public async insertPending(_payment: INewReservationPayment): Promise<void> {
    throw new Error('unused');
  }

  public async findForPay(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentForPay | null> {
    const reservationStatus = this.reservations.statusById.get(reservationId);
    if (!reservationStatus) return null;
    const row = this.rows.get(`${reservationId}:${kind}`);
    return { reservationStatus, payment: row ? { ...row } : null };
  }

  public async lockByReservationKind(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord | null> {
    this.reservations.order.push(`lock:payment:${kind}`);
    const row = this.rows.get(`${reservationId}:${kind}`);
    return row ? { ...row } : null;
  }

  public async save(record: IReservationPaymentRecord): Promise<IReservationPaymentRecord> {
    const saved = { ...record };
    this.rows.set(`${record.reservationId}:${record.kind}`, saved);
    return { ...saved };
  }
}

class MemorySlipLedger extends ISlipLedger {
  public readonly spent = new Map<string, SpentSlip>();

  public constructor(private readonly order: string[]) {
    super();
  }

  public async spend(slip: SpentSlip): Promise<void> {
    this.order.push(`ledger:${slip.transRef}`);
    if (this.spent.has(slip.transRef)) {
      throw new DomainException('SLIP_ALREADY_USED', 'สลิปนี้ใช้แล้ว', 409);
    }
    this.spent.set(slip.transRef, slip);
  }
}

class StubSlipVerifier extends SlipVerifier {
  public next: SlipVerifyResult = { kind: 'unavailable' };
  public calls = 0;
  public onVerify: (() => void) | null = null;

  public async verify(_input: SlipCheck, _context: SlipVerifyContext): Promise<SlipVerifyResult> {
    this.calls += 1;
    if (this.onVerify) this.onVerify();
    return this.next;
  }
}

class MemoryAudit {
  public readonly rows: AuditRecord[] = [];
  public async record(input: AuditRecord): Promise<void> {
    this.rows.push(input);
  }
}

function makePayment(overrides: Partial<IReservationPaymentRecord> = {}): IReservationPaymentRecord {
  return {
    id: 'pay-1',
    reservationId: 'res-1',
    kind: 'deposit',
    amount: '600.00',
    method: 'promptpay',
    status: 'pending',
    qrPayload: null,
    slipTransRef: null,
    confirmedVia: null,
    paidAt: null,
    resolvedBy: null,
    resolvedNote: null,
    ...overrides,
  };
}

async function setup() {
  const reservations = new MemoryReservationRepo();
  const payments = new MemoryPaymentRepo(reservations);
  const ledger = new MemorySlipLedger(reservations.order);
  const verifier = new StubSlipVerifier();
  const audit = new MemoryAudit();
  const moduleRef = await Test.createTestingModule({
    providers: [
      ReservationSlipCompleter,
      ReservationSlipService,
      { provide: IReservationRepository, useValue: reservations },
      { provide: IReservationPaymentRepository, useValue: payments },
      { provide: ISlipLedger, useValue: ledger },
      { provide: SlipVerifier, useValue: verifier },
      { provide: AuditLogService, useValue: audit },
      { provide: Clock, useValue: new FixedClock() },
    ],
  }).compile();
  const service = moduleRef.get(ReservationSlipService);
  return { reservations, payments, ledger, verifier, audit, service };
}

describe('ReservationSlipService', () => {
  it('completes a verified slip in lock order reservation → payment → ledger and records overpay in audit', async () => {
    const { reservations, payments, ledger, verifier, audit, service } = await setup();
    reservations.add('res-1', 'booked');
    payments.add(makePayment());
    verifier.next = { kind: 'verified', transRef: 'DEP-OVER', amount: '1000.00', receiverMatch: 'matched' };

    const view = await service.verify({ reservationId: 'res-1', kind: 'deposit', slip: { payload: 'QR' } });
    expect(view).toEqual({
      id: 'pay-1',
      kind: 'deposit',
      amount: '600.00',
      method: 'promptpay',
      status: 'paid',
      confirmedVia: 'slip_verify',
      paidAt: NOW.toISOString(),
      resolvedNote: null,
    });
    expect(reservations.order).toEqual(['lock:reservation:res-1', 'lock:payment:deposit', 'ledger:DEP-OVER']);
    expect(ledger.spent.get('DEP-OVER')).toEqual({
      transRef: 'DEP-OVER',
      ownerType: 'reservation_payment',
      ownerId: 'pay-1',
    });
    expect(audit.rows).toEqual([
      {
        entity: 'reservation_payment',
        entityId: 'pay-1',
        action: 'UPDATE',
        changedFields: {
          status: { from: 'pending', to: 'paid' },
          transRef: { from: null, to: 'DEP-OVER' },
          slipAmount: { from: null, to: '1000.00' },
        },
      },
    ]);
  });

  it('skips the verifier when booking or payment is not payable before the external call', async () => {
    const { reservations, payments, verifier, service } = await setup();
    reservations.add('res-declined', 'declined');
    await expect(
      service.verify({ reservationId: 'res-declined', kind: 'deposit', slip: { payload: 'QR' } }),
    ).rejects.toMatchObject({ code: 'RESERVATION_NOT_OPEN', errorData: { reason: 'not_pending' } });

    reservations.add('res-paid', 'booked');
    payments.add(makePayment({ reservationId: 'res-paid', status: 'paid' }));
    await expect(
      service.verify({ reservationId: 'res-paid', kind: 'deposit', slip: { payload: 'QR' } }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });

    expect(verifier.calls).toBe(0);
  });

  it('audits REJECT rows for provider errors and in-tx slip rejections without spending the ledger', async () => {
    const { reservations, payments, ledger, verifier, audit, service } = await setup();
    reservations.add('res-1', 'booked');
    payments.add(makePayment());
    ledger.spent.set('DEP-USED', { transRef: 'DEP-USED', ownerType: 'payment', ownerId: 'bill-1' });

    const cases: Array<{ next: SlipVerifyResult; code: string; status: number }> = [
      { next: { kind: 'invalid' }, code: 'SLIP_INVALID', status: 422 },
      { next: { kind: 'pending' }, code: 'SLIP_PENDING', status: 409 },
      { next: { kind: 'unavailable' }, code: 'SLIP_SERVICE_UNAVAILABLE', status: 503 },
      { next: { kind: 'verified', transRef: 'R1', amount: '600.00', receiverMatch: 'not_matched' }, code: 'SLIP_WRONG_RECEIVER', status: 422 },
      { next: { kind: 'verified', transRef: 'R2', amount: '600.00', receiverMatch: 'unknown' }, code: 'SLIP_RECEIVER_UNCLEAR', status: 422 },
      { next: { kind: 'verified', transRef: 'R3', amount: '500.00', receiverMatch: 'matched' }, code: 'SLIP_AMOUNT_SHORT', status: 422 },
      { next: { kind: 'verified', transRef: 'DEP-USED', amount: '600.00', receiverMatch: 'matched' }, code: 'SLIP_ALREADY_USED', status: 409 },
    ];

    for (const item of cases) {
      verifier.next = item.next;
      await expect(
        service.verify({ reservationId: 'res-1', kind: 'deposit', slip: { payload: 'QR' } }),
      ).rejects.toMatchObject({ code: item.code, status: item.status });
    }

    expect(payments.get('res-1', 'deposit')?.status).toBe('pending');
    expect(ledger.spent.size).toBe(1);
    expect(audit.rows).toHaveLength(7);
    expect(audit.rows.every((row) => row.action === 'REJECT')).toBe(true);
    expect(audit.rows[6]?.changedFields).toEqual({
      reason: { from: null, to: 'SLIP_ALREADY_USED' },
      transRef: { from: null, to: 'DEP-USED' },
      amount: { from: null, to: '600.00' },
    });
  });

  it('writes a REJECT audit row when booking cancels or payment is recorded during external verify', async () => {
    const { reservations, payments, verifier, audit, service } = await setup();
    reservations.add('res-1', 'booked');
    payments.add(makePayment());
    verifier.next = { kind: 'verified', transRef: 'DEP-LATE', amount: '600.00', receiverMatch: 'matched' };
    verifier.onVerify = () => {
      reservations.statusById.set('res-1', 'cancelled');
    };

    await expect(
      service.verify({ reservationId: 'res-1', kind: 'deposit', slip: { payload: 'QR' } }),
    ).rejects.toMatchObject({ code: 'RESERVATION_NOT_OPEN' });
    expect(audit.rows[0]).toEqual({
      entity: 'reservation_payment',
      entityId: 'pay-1',
      action: 'REJECT',
      changedFields: {
        reason: { from: null, to: 'RESERVATION_NOT_OPEN' },
        transRef: { from: null, to: 'DEP-LATE' },
        amount: { from: null, to: '600.00' },
      },
    });
  });
});
