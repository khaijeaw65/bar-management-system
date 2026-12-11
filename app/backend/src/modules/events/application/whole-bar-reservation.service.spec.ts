import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WholeBarWrite } from '@bar/contracts';
import type {
  IBookingWindow,
  ILockedReservation,
  INewReservation,
  IOverlapQuery,
  IOverlappingReservation,
  IReservationRecord,
  IReservationUpdate,
  ISeatState,
} from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { WholeBarReservationService } from './whole-bar-reservation.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const BOOKED = {
  id: 'b1',
  guestName: 'คุณเอ',
  startsAt: new Date('2027-01-15T13:00:00.000Z'),
  seats: ['T1'],
};

class MemoryReservationRepository extends IReservationRepository {
  public readonly rows = new Map<string, IReservationRecord>();
  public overlapping: IOverlappingReservation[] = [];
  public ticketedEvent = false;
  public readonly overlapQueries: IOverlapQuery[] = [];
  private nextId = 1;

  public async list(): Promise<IReservationRecord[]> {
    return [...this.rows.values()];
  }

  public async findById(id: string): Promise<IReservationRecord | null> {
    return this.rows.get(id) ?? null;
  }

  public async lockById(id: string): Promise<ILockedReservation | null> {
    const row = this.rows.get(id);
    if (!row) return null;
    return {
      id: row.id,
      scope: row.scope,
      status: row.status,
      startsAt: row.startsAt,
      releaseAt: row.releaseAt,
      guestName: row.guestName,
      headcount: row.headcount,
      seatIds: [],
    };
  }

  public async findSeats(): Promise<ISeatState[]> {
    return [];
  }

  public async insertRequest(): Promise<string> {
    throw new Error('guest requests are not written by this service');
  }

  public async findPhonesDueForPurge(): Promise<string[]> {
    throw new Error('the phone purge is not part of this service');
  }

  public async clearPhones(): Promise<number> {
    throw new Error('the phone purge is not part of this service');
  }

  public async insert(reservation: INewReservation): Promise<string> {
    const id = `w${this.nextId++}`;
    this.rows.set(id, {
      id,
      scope: reservation.scope,
      source: 'staff',
      status: 'booked',
      startsAt: reservation.fields.startsAt,
      releaseAt: reservation.fields.releaseAt,
      endsAt: reservation.fields.endsAt,
      guestName: reservation.fields.guestName,
      guestPhone: reservation.fields.guestPhone,
      headcount: reservation.fields.headcount,
      note: reservation.fields.note,
      seats: [],
      visitId: null,
      depositStatus: null,
      depositAmount: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });
    return id;
  }

  public async update(change: IReservationUpdate): Promise<void> {
    const row = this.require(change.id);
    row.startsAt = change.fields.startsAt;
    row.endsAt = change.fields.endsAt;
  }

  public async saveReleaseAt(): Promise<void> {
    throw new Error('not used by whole bar');
  }

  public async markCancelled(id: string): Promise<void> {
    this.require(id).status = 'cancelled';
  }

  public async markArrived(): Promise<void> {
    throw new Error('not used by whole bar');
  }

  public async overlapsWholeBar(): Promise<boolean> {
    return false;
  }

  public async findOverlapping(query: IOverlapQuery): Promise<IOverlappingReservation[]> {
    this.overlapQueries.push(query);
    return this.overlapping;
  }

  public async overlapsPublishedTicketedEvent(): Promise<boolean> {
    return this.ticketedEvent;
  }

  private require(id: string): IReservationRecord {
    const row = this.rows.get(id);
    if (!row) throw new Error(`no reservation ${id}`);
    return row;
  }
}

class RecordingNightLock extends IReservationNightLock {
  public readonly windows: IBookingWindow[] = [];

  public async acquire(window: IBookingWindow): Promise<void> {
    this.windows.push({ startsAt: window.startsAt, endsAt: window.endsAt });
  }
}

function body(overrides: Partial<WholeBarWrite> = {}): WholeBarWrite {
  return {
    startsAt: '2027-01-15T12:00:00.000Z',
    endsAt: '2027-01-15T19:00:00.000Z',
    guestName: 'งานวันเกิด',
    guestPhone: null,
    headcount: 30,
    note: null,
    ...overrides,
  };
}

describe('WholeBarReservationService', () => {
  let repository: MemoryReservationRepository;
  let nightLock: RecordingNightLock;
  let service: WholeBarReservationService;

  beforeEach(() => {
    repository = new MemoryReservationRepository();
    nightLock = new RecordingNightLock();
    service = new WholeBarReservationService(repository, nightLock);
  });

  it('books the whole bar with no seats, under the night locks of its window', async () => {
    const created = await service.create(body());
    expect(created).toMatchObject({ scope: 'whole_bar', status: 'booked', seats: [], releaseAt: null });
    expect(nightLock.windows).toEqual([
      { startsAt: new Date('2027-01-15T12:00:00.000Z'), endsAt: new Date('2027-01-15T19:00:00.000Z') },
    ]);
  });

  it('lists the bookings in the way, without phones', async () => {
    repository.overlapping = [BOOKED];
    await expect(service.create(body())).rejects.toMatchObject({
      code: 'RESERVATION_CONFLICT',
      errorData: { overlapping: [{ id: 'b1', guestName: 'คุณเอ', startsAt: '2027-01-15T13:00:00.000Z', seats: ['T1'] }] },
    });
    expect(repository.rows.size).toBe(0);
  });

  it('refuses a published ticketed event in the window with an empty list', async () => {
    repository.ticketedEvent = true;
    await expect(service.create(body())).rejects.toMatchObject({
      code: 'RESERVATION_CONFLICT',
      errorData: { overlapping: [] },
    });
  });

  it('edits with its own id left out of the overlap check, then cancels once', async () => {
    const created = await service.create(body());
    const edited = await service.update(created.id, body({ endsAt: '2027-01-15T20:00:00.000Z' }));
    expect(edited.endsAt).toBe('2027-01-15T20:00:00.000Z');
    expect(repository.overlapQueries.at(-1)?.excludeId).toBe(created.id);
    expect((await service.cancel(created.id)).status).toBe('cancelled');
    await expect(service.cancel(created.id)).rejects.toMatchObject({
      code: 'RESERVATION_NOT_OPEN',
      errorData: { reason: 'not_pending' },
    });
  });

  it('does not find seat bookings or unknown ids on the owner routes', async () => {
    const created = await service.create(body());
    const row = repository.rows.get(created.id);
    if (row) row.scope = 'seats';
    await expect(service.update(created.id, body())).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    await expect(service.cancel('missing')).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });
});
