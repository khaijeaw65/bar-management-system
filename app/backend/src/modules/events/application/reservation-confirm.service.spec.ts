import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfirmSeatRequest } from '@bar/contracts';
import type {
  IBookingWindow,
  ILockedReservation,
  INewReservationPayment,
  IReservationRecord,
  ISeatConfirmation,
  ISeatState,
} from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationPaymentRepository } from '../domain/ports/reservation-payment.repository.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { ReservationConfirmService } from './reservation-confirm.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const STARTS_AT = new Date('2027-01-15T13:00:00.000Z');
const NOT_USED = 'not used by confirm / decline';

class MemoryReservationRepository extends IReservationRepository {
  public readonly rows = new Map<string, IReservationRecord>();
  public readonly confirmations: ISeatConfirmation[] = [];
  public inactiveSeats = new Set<string>();
  public wholeBarBlocks = false;
  public readonly calls: string[] = [];

  public add(id: string, overrides: Partial<IReservationRecord> = {}): void {
    this.rows.set(id, {
      id,
      scope: 'seats',
      source: 'guest',
      status: 'requested',
      startsAt: STARTS_AT,
      releaseAt: null,
      endsAt: null,
      guestName: 'คุณเอ',
      guestPhone: '0800000001',
      headcount: 4,
      note: null,
      seats: [],
      visitId: null,
      depositStatus: null,
      depositAmount: null,
      feeStatus: null,
      feeAmount: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
      ...overrides,
    });
  }

  public async findById(id: string): Promise<IReservationRecord | null> {
    return this.rows.get(id) ?? null;
  }

  public async lockById(id: string): Promise<ILockedReservation | null> {
    this.calls.push('lock');
    const row = this.rows.get(id);
    if (!row) return null;
    return {
      id,
      scope: row.scope,
      status: row.status,
      startsAt: row.startsAt,
      releaseAt: row.releaseAt,
      endsAt: row.endsAt,
      guestName: row.guestName,
      headcount: row.headcount,
      seatIds: [],
    };
  }

  public async findSeats(ids: string[]): Promise<ISeatState[]> {
    return ids
      .filter((id) => id !== 'unknown')
      .map((id) => ({ id, label: id.toUpperCase(), isActive: !this.inactiveSeats.has(id) }));
  }

  public async overlapsWholeBar(): Promise<boolean> {
    this.calls.push('overlap');
    return this.wholeBarBlocks;
  }

  public async confirmSeats(confirmation: ISeatConfirmation): Promise<void> {
    this.calls.push('confirm');
    this.confirmations.push(confirmation);
    const row = this.require(confirmation.id);
    row.status = 'booked';
    row.releaseAt = confirmation.releaseAt;
  }

  public async markDeclined(id: string): Promise<void> {
    this.require(id).status = 'declined';
  }

  public async list(): Promise<IReservationRecord[]> {
    throw new Error(NOT_USED);
  }

  public async insert(): Promise<string> {
    throw new Error(NOT_USED);
  }

  public async insertRequest(): Promise<string> {
    throw new Error(NOT_USED);
  }

  public async markBookedWholeBar(): Promise<void> {
    throw new Error(NOT_USED);
  }

  public async update(): Promise<void> {
    throw new Error(NOT_USED);
  }

  public async saveReleaseAt(): Promise<void> {
    throw new Error(NOT_USED);
  }

  public async markCancelled(): Promise<void> {
    throw new Error(NOT_USED);
  }

  public async markArrived(): Promise<void> {
    throw new Error(NOT_USED);
  }

  public async findOverlapping(): Promise<never[]> {
    throw new Error(NOT_USED);
  }

  public async findPhonesDueForPurge(): Promise<string[]> {
    throw new Error(NOT_USED);
  }

  public async clearPhones(): Promise<number> {
    throw new Error(NOT_USED);
  }

  public async overlapsPublishedTicketedEvent(): Promise<boolean> {
    throw new Error(NOT_USED);
  }

  private require(id: string): IReservationRecord {
    const row = this.rows.get(id);
    if (!row) throw new Error(`no reservation ${id}`);
    return row;
  }
}

class MemoryPaymentRepository extends IReservationPaymentRepository {
  public readonly rows: INewReservationPayment[] = [];

  public async insertPending(payment: INewReservationPayment): Promise<void> {
    this.rows.push(payment);
  }

  public async findForPay(): Promise<null> {
    throw new Error('not used by confirm');
  }

  public async lockByReservationKind(): Promise<null> {
    throw new Error('not used by confirm');
  }

  public async save(): Promise<never> {
    throw new Error('not used by confirm');
  }
}

class RecordingNightLock extends IReservationNightLock {
  public readonly windows: IBookingWindow[] = [];
  public constructor(private readonly calls: string[]) {
    super();
  }

  public async acquire(window: IBookingWindow): Promise<void> {
    this.calls.push('night');
    this.windows.push({ startsAt: window.startsAt, endsAt: window.endsAt });
  }
}

function input(overrides: Partial<ConfirmSeatRequest> = {}): ConfirmSeatRequest {
  return { tableSeatIds: ['t1', 't2'], releaseAt: '2027-01-15T14:00:00.000Z', depositAmount: '600.00', ...overrides };
}

describe('ReservationConfirmService', () => {
  let repository: MemoryReservationRepository;
  let payments: MemoryPaymentRepository;
  let nightLock: RecordingNightLock;
  let service: ReservationConfirmService;

  beforeEach(() => {
    repository = new MemoryReservationRepository();
    repository.add('r1');
    payments = new MemoryPaymentRepository();
    nightLock = new RecordingNightLock(repository.calls);
    service = new ReservationConfirmService(repository, payments, nightLock);
  });

  it('books the seats under the night locks of [startsAt, releaseAt] and writes one pending deposit', async () => {
    const confirmed = await service.confirm('r1', input());
    expect(confirmed.status).toBe('booked');
    expect(repository.confirmations).toEqual([
      { id: 'r1', releaseAt: new Date('2027-01-15T14:00:00.000Z'), tableSeatIds: ['t1', 't2'] },
    ]);
    expect(nightLock.windows).toEqual([{ startsAt: STARTS_AT, endsAt: new Date('2027-01-15T14:00:00.000Z') }]);
    expect(payments.rows).toEqual([{ reservationId: 'r1', kind: 'deposit', amount: '600.00' }]);
  });

  it('locks the row, then the nights, then reads the overlap, then writes (P-6)', async () => {
    await service.confirm('r1', input());
    expect(repository.calls).toEqual(['lock', 'night', 'overlap', 'confirm']);
  });

  it('writes no payment for a ฿0 deposit and holds just the start without a release', async () => {
    await service.confirm('r1', input({ depositAmount: '0.00', releaseAt: null }));
    expect(payments.rows).toEqual([]);
    expect(nightLock.windows).toEqual([{ startsAt: STARTS_AT, endsAt: STARTS_AT }]);
    expect(repository.confirmations[0]?.releaseAt).toBeNull();
  });

  it('keeps the amount as the string it came in, however large', async () => {
    await service.confirm('r1', input({ depositAmount: '9007199254740993.10' }));
    expect(payments.rows[0]?.amount).toBe('9007199254740993.10');
  });

  it('refuses an unknown id, a row that is not requested, and a whole-bar request', async () => {
    repository.add('r2', { status: 'booked' });
    repository.add('r3', { scope: 'whole_bar', endsAt: new Date('2027-01-16T02:00:00.000Z') });
    await expect(service.confirm('missing', input())).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    await expect(service.confirm('r2', input())).rejects.toMatchObject({
      code: 'RESERVATION_NOT_OPEN',
      errorData: { reason: 'not_pending' },
    });
    await expect(service.confirm('r3', input())).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    repository.add('r5', { scope: 'whole_bar', status: 'booked', endsAt: new Date('2027-01-16T02:00:00.000Z') });
    await expect(service.confirm('r5', input())).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    expect(repository.confirmations).toEqual([]);
    expect(payments.rows).toEqual([]);
  });

  it('refuses a release at or before the start, or more than 12 hours after it, before any seat or night work', async () => {
    for (const releaseAt of ['2027-01-15T13:00:00.000Z', '2027-01-15T12:00:00.000Z', '2027-01-16T01:00:01.000Z']) {
      await expect(service.confirm('r1', input({ releaseAt }))).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        status: 400,
      });
    }
    expect(repository.calls).toEqual(['lock', 'lock', 'lock']);
    expect(nightLock.windows).toEqual([]);
  });

  it('allows a release exactly 12 hours after the start', async () => {
    await service.confirm('r1', input({ releaseAt: '2027-01-16T01:00:00.000Z' }));
    expect(repository.confirmations).toHaveLength(1);
  });

  it('refuses an unknown or inactive seat with 400 and writes nothing', async () => {
    repository.inactiveSeats.add('t2');
    await expect(service.confirm('r1', input())).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    await expect(service.confirm('r1', input({ tableSeatIds: ['unknown'] }))).rejects.toMatchObject({ status: 400 });
    expect(repository.confirmations).toEqual([]);
    expect(nightLock.windows).toEqual([]);
  });

  it('refuses a night a confirmed whole bar holds, with no data, and writes nothing', async () => {
    repository.wholeBarBlocks = true;
    await expect(service.confirm('r1', input())).rejects.toMatchObject({
      code: 'RESERVATION_CONFLICT',
      status: 409,
      errorData: null,
    });
    expect(repository.confirmations).toEqual([]);
    expect(payments.rows).toEqual([]);
  });

  it('declines a seat or whole-bar request, once', async () => {
    repository.add('r4', { scope: 'whole_bar', endsAt: new Date('2027-01-16T02:00:00.000Z') });
    expect((await service.decline('r1')).status).toBe('declined');
    expect((await service.decline('r4')).status).toBe('declined');
    await expect(service.decline('r1')).rejects.toMatchObject({
      code: 'RESERVATION_NOT_OPEN',
      errorData: { reason: 'not_pending' },
    });
    await expect(service.decline('missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(repository.rows.get('r1')?.guestPhone).toBe('0800000001');
  });
});
