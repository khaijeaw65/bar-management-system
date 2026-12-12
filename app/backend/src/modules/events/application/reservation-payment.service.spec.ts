import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { ReservationPaymentKind, ReservationStatus } from '@bar/contracts';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { IPromptPayQr } from '../domain/ports/promptpay-qr.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type {
  ILockedReservation,
  INewReservationPayment,
  IReservationPaymentForPay,
  IReservationPaymentRecord,
} from '../domain/reservations.types.js';
import { ReservationPaymentService } from './reservation-payment.service.js';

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
  public readonly locks = new Map<string, ILockedReservation>();
  public readonly order: string[] = [];

  public add(id: string, status: ReservationStatus): void {
    this.locks.set(id, {
      id,
      scope: 'seats',
      status,
      startsAt: NOW,
      releaseAt: null,
      endsAt: null,
      guestName: 'คุณเอ',
      headcount: 4,
      seatIds: [],
    });
  }

  public async lockById(id: string): Promise<ILockedReservation | null> {
    this.order.push(`lock:reservation:${id}`);
    return this.locks.get(id) ?? null;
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
  public saveCount = 0;

  public constructor(private readonly order: string[]) {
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

  public async findForPay(): Promise<IReservationPaymentForPay | null> {
    throw new Error('unused');
  }

  public async lockByReservationKind(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord | null> {
    this.order.push(`lock:payment:${kind}`);
    const row = this.rows.get(`${reservationId}:${kind}`);
    return row ? { ...row } : null;
  }

  public async save(record: IReservationPaymentRecord): Promise<IReservationPaymentRecord> {
    this.saveCount += 1;
    const saved = { ...record };
    this.rows.set(`${record.reservationId}:${record.kind}`, saved);
    return { ...saved };
  }
}

class StubPromptPayQr extends IPromptPayQr {
  public payload = 'QR-PAYLOAD-1';
  public error: DomainException | null = null;

  public constructor(private readonly order: string[]) {
    super();
  }

  public async payloadFor(amount: string): Promise<string> {
    this.order.push(`qr:venue:${amount}`);
    if (this.error) throw this.error;
    return this.payload;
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
  const payments = new MemoryPaymentRepo(reservations.order);
  const qr = new StubPromptPayQr(reservations.order);
  const audit = new MemoryAudit();
  const moduleRef = await Test.createTestingModule({
    providers: [
      ReservationPaymentService,
      { provide: IReservationRepository, useValue: reservations },
      { provide: IReservationPaymentRepository, useValue: payments },
      { provide: IPromptPayQr, useValue: qr },
      { provide: AuditLogService, useValue: audit },
      { provide: Clock, useValue: new FixedClock() },
    ],
  }).compile();
  const service = moduleRef.get(ReservationPaymentService);
  return { reservations, payments, qr, audit, service };
}

describe('ReservationPaymentService', () => {
  it('rebuilds QR in lock order reservation → payment → venue and saves only when payload changes', async () => {
    const { reservations, payments, qr, service } = await setup();
    reservations.add('res-1', 'booked');
    payments.add(makePayment());

    const first = await service.qr({ reservationId: 'res-1', kind: 'deposit' });
    expect(first).toEqual({ qrPayload: 'QR-PAYLOAD-1', amount: '600.00', kind: 'deposit' });
    expect(reservations.order).toEqual(['lock:reservation:res-1', 'lock:payment:deposit', 'qr:venue:600.00']);
    expect(payments.saveCount).toBe(1);
    expect(payments.get('res-1', 'deposit')?.qrPayload).toBe('QR-PAYLOAD-1');

    const second = await service.qr({ reservationId: 'res-1', kind: 'deposit' });
    expect(second.qrPayload).toBe('QR-PAYLOAD-1');
    expect(payments.saveCount).toBe(1);

    qr.payload = 'QR-PAYLOAD-2';
    const third = await service.qr({ reservationId: 'res-1', kind: 'deposit' });
    expect(third.qrPayload).toBe('QR-PAYLOAD-2');
    expect(payments.saveCount).toBe(2);
    expect(payments.get('res-1', 'deposit')?.qrPayload).toBe('QR-PAYLOAD-2');
  });

  it('rejects QR for unknown booking, cancelled booking, missing row, paid row, and missing PromptPay', async () => {
    const { reservations, payments, qr, service } = await setup();
    await expect(service.qr({ reservationId: 'missing', kind: 'deposit' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });

    reservations.add('res-cancelled', 'cancelled');
    await expect(service.qr({ reservationId: 'res-cancelled', kind: 'deposit' })).rejects.toMatchObject({
      code: 'RESERVATION_NOT_OPEN',
      errorData: { reason: 'not_pending' },
    });

    reservations.add('res-no-row', 'booked');
    await expect(service.qr({ reservationId: 'res-no-row', kind: 'deposit' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    reservations.add('res-paid', 'booked');
    payments.add(makePayment({ reservationId: 'res-paid', status: 'paid' }));
    await expect(service.qr({ reservationId: 'res-paid', kind: 'deposit' })).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
    });

    reservations.add('res-1', 'booked');
    payments.add(makePayment());
    qr.error = new DomainException('PROMPTPAY_NOT_SET', 'ยังไม่ได้ตั้งพร้อมเพย์', 409);
    await expect(service.qr({ reservationId: 'res-1', kind: 'deposit' })).rejects.toMatchObject({
      code: 'PROMPTPAY_NOT_SET',
    });
  });

  it('records cash and manual promptpay payments, allows arrived bookings, and audits note only when given', async () => {
    const { reservations, payments, audit, service } = await setup();
    reservations.add('res-1', 'arrived');
    payments.add(makePayment());

    const cash = await service.record({
      reservationId: 'res-1',
      kind: 'deposit',
      method: 'cash',
      note: 'จ่ายหน้าร้าน',
    });
    expect(cash).toEqual({
      id: 'pay-1',
      kind: 'deposit',
      amount: '600.00',
      method: 'cash',
      status: 'paid',
      confirmedVia: 'cash',
      paidAt: NOW.toISOString(),
      resolvedNote: null,
    });
    expect(audit.rows[0]?.changedFields).toEqual({
      status: { from: 'pending', to: 'paid' },
      method: { from: 'promptpay', to: 'cash' },
      note: { from: null, to: 'จ่ายหน้าร้าน' },
    });

    reservations.add('res-2', 'booked');
    payments.add(makePayment({ id: 'pay-2', reservationId: 'res-2' }));
    const manual = await service.record({
      reservationId: 'res-2',
      kind: 'deposit',
      method: 'promptpay',
      note: null,
    });
    expect(manual.confirmedVia).toBe('manual');
    expect(audit.rows[1]?.changedFields).toEqual({
      status: { from: 'pending', to: 'paid' },
      method: { from: 'promptpay', to: 'promptpay' },
    });
    expect('note' in (audit.rows[1]?.changedFields ?? {})).toBe(false);
  });

  it('refunds and forfeits paid rows on cancelled bookings without changing method', async () => {
    const { reservations, payments, audit, service } = await setup();
    reservations.add('res-1', 'cancelled');
    payments.add(makePayment({ status: 'paid', method: 'promptpay', confirmedVia: 'slip_verify', paidAt: NOW }));

    const refunded = await service.refund({
      reservationId: 'res-1',
      kind: 'deposit',
      method: 'cash',
      note: 'คืนเงินสด',
      staffId: 'owner-1',
    });
    expect(refunded).toMatchObject({ status: 'refunded', method: 'promptpay', resolvedNote: 'คืนเงินสด' });
    expect(payments.get('res-1', 'deposit')).toMatchObject({
      method: 'promptpay',
      resolvedBy: 'owner-1',
      resolvedNote: 'คืนเงินสด',
    });
    expect(audit.rows[0]?.changedFields).toEqual({
      status: { from: 'paid', to: 'refunded' },
      note: { from: null, to: 'คืนเงินสด' },
      refundMethod: { from: null, to: 'cash' },
    });

    reservations.add('res-2', 'cancelled');
    payments.add(makePayment({ id: 'pay-2', reservationId: 'res-2', status: 'paid', method: 'cash', paidAt: NOW }));
    const forfeited = await service.forfeit({
      reservationId: 'res-2',
      kind: 'deposit',
      note: 'ไม่มา',
      staffId: 'owner-1',
    });
    expect(forfeited).toMatchObject({ status: 'forfeited', method: 'cash', resolvedNote: 'ไม่มา' });
    expect(audit.rows[1]?.changedFields).toEqual({
      status: { from: 'paid', to: 'forfeited' },
      note: { from: null, to: 'ไม่มา' },
    });
  });

  it('refuses refund or forfeit when booking is not cancelled or payment is not paid', async () => {
    const { reservations, payments, service } = await setup();
    reservations.add('res-booked', 'booked');
    payments.add(makePayment({ reservationId: 'res-booked', status: 'paid' }));
    await expect(
      service.refund({ reservationId: 'res-booked', kind: 'deposit', method: 'cash', note: 'x', staffId: 'o' }),
    ).rejects.toMatchObject({ code: 'RESERVATION_NOT_OPEN', errorData: { reason: 'not_pending' } });

    reservations.add('res-pending', 'cancelled');
    payments.add(makePayment({ reservationId: 'res-pending', status: 'pending' }));
    await expect(
      service.forfeit({ reservationId: 'res-pending', kind: 'deposit', note: null, staffId: 'o' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
  });
});
