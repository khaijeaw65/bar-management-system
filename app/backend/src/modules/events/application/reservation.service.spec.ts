import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReservationSeatsWrite } from '@bar/contracts';
import type {
  IBookingWindow,
  ILockedReservation,
  INewReservation,
  IOverlapQuery,
  IOverlappingReservation,
  IReservationRange,
  IReservationRecord,
  IReservationUpdate,
  IReservedVisit,
  ISeatState,
} from '../domain/reservations.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import { IVisitOpener } from '../domain/ports/visit-opener.port.js';
import { DomainException } from '../../../common/domain-exception.js';
import { ReservationService } from './reservation.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const OFF = '33333333-3333-4333-8333-333333333333';
const DAY_MS = 24 * 60 * 60 * 1000;

class MemoryReservationRepository extends IReservationRepository {
  public readonly rows = new Map<string, IReservationRecord>();
  public readonly seats: ISeatState[] = [
    { id: T1, label: 'T1', isActive: true },
    { id: T2, label: 'T2', isActive: true },
    { id: OFF, label: 'T3', isActive: false },
  ];
  public wholeBars: IBookingWindow[] = [];
  public phonePurges = new Map<string, Date | null>();
  private nextId = 1;

  public async list(range: IReservationRange): Promise<IReservationRecord[]> {
    return [...this.rows.values()].filter((row) => row.startsAt >= range.from && row.startsAt < range.to);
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
      endsAt: row.endsAt,
      guestName: row.guestName,
      headcount: row.headcount,
      seatIds: row.seats.map((seat) => seat.id),
    };
  }

  public async findSeats(ids: string[]): Promise<ISeatState[]> {
    return this.seats.filter((seat) => ids.includes(seat.id));
  }

  public async insertRequest(): Promise<string> {
    throw new Error('guest requests are not written by this service');
  }

  public async confirmSeats(): Promise<void> {
    throw new Error('confirming a request is not part of this service');
  }

  public async markBookedWholeBar(): Promise<void> {
    throw new Error('confirming a request is not part of this service');
  }

  public async markDeclined(): Promise<void> {
    throw new Error('declining a request is not part of this service');
  }

  public async findPhonesDueForPurge(): Promise<string[]> {
    throw new Error('the phone purge is not part of this service');
  }

  public async clearPhones(): Promise<number> {
    throw new Error('the phone purge is not part of this service');
  }

  public async insert(reservation: INewReservation): Promise<string> {
    const id = `r${this.nextId++}`;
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
      seats: this.seats.filter((seat) => reservation.tableSeatIds.includes(seat.id)),
      visitId: null,
      depositStatus: null,
      depositAmount: null,
      feeStatus: null,
      feeAmount: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });
    this.phonePurges.set(id, reservation.fields.phonePurgeAt);
    return id;
  }

  public async update(change: IReservationUpdate): Promise<void> {
    const row = this.require(change.id);
    row.startsAt = change.fields.startsAt;
    row.releaseAt = change.fields.releaseAt;
    row.guestName = change.fields.guestName;
    row.note = change.fields.note;
    if (change.tableSeatIds) row.seats = this.seats.filter((seat) => change.tableSeatIds?.includes(seat.id));
    this.phonePurges.set(change.id, change.fields.phonePurgeAt);
  }

  public async saveReleaseAt(id: string, releaseAt: Date): Promise<void> {
    this.require(id).releaseAt = releaseAt;
  }

  public async markCancelled(id: string): Promise<void> {
    this.require(id).status = 'cancelled';
  }

  public async markArrived(id: string, visitId: string): Promise<void> {
    const row = this.require(id);
    row.status = 'arrived';
    row.visitId = visitId;
  }

  public async overlapsWholeBar(window: IBookingWindow): Promise<boolean> {
    return this.wholeBars.some((bar) => bar.startsAt <= window.endsAt && window.startsAt <= bar.endsAt);
  }

  public async findOverlapping(_query: IOverlapQuery): Promise<IOverlappingReservation[]> {
    return [];
  }

  public async overlapsPublishedTicketedEvent(_window: IBookingWindow): Promise<boolean> {
    return false;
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

class RecordingVisitOpener extends IVisitOpener {
  public readonly opened: IReservedVisit[] = [];
  public readonly announced: string[] = [];
  public busySeats: string[] = [];

  public async openReserved(visit: IReservedVisit): Promise<string> {
    if (this.busySeats.includes(visit.tableSeatId)) {
      throw new DomainException('SEAT_IN_USE', 'มีแขกอยู่ที่โต๊ะนี้', 409);
    }
    this.opened.push(visit);
    return `visit-${this.opened.length}`;
  }

  public async announceOpened(tableSeatId: string, visitId: string): Promise<void> {
    this.announced.push(`${tableSeatId}:${visitId}`);
  }
}

function body(overrides: Partial<ReservationSeatsWrite> = {}): ReservationSeatsWrite {
  return {
    tableSeatIds: [T1],
    startsAt: '2027-01-15T13:00:00.000Z',
    releaseAt: '2027-01-15T14:00:00.000Z',
    guestName: 'คุณเอ',
    guestPhone: '081-234-5678',
    headcount: 4,
    note: '  ',
    ...overrides,
  };
}

describe('ReservationService', () => {
  let repository: MemoryReservationRepository;
  let nightLock: RecordingNightLock;
  let visitOpener: RecordingVisitOpener;
  let service: ReservationService;

  beforeEach(() => {
    repository = new MemoryReservationRepository();
    nightLock = new RecordingNightLock();
    visitOpener = new RecordingVisitOpener();
    service = new ReservationService(repository, nightLock, visitOpener);
  });

  it('books seats, sets the phone purge 30 days after the start, blanks the note, locks the window', async () => {
    const created = await service.create(body());
    expect(created).toMatchObject({ scope: 'seats', status: 'booked', note: null, depositStatus: null, depositAmount: null });
    expect(repository.phonePurges.get(created.id)).toEqual(new Date(Date.parse(body().startsAt) + 30 * DAY_MS));
    expect(nightLock.windows).toEqual([
      { startsAt: new Date('2027-01-15T13:00:00.000Z'), endsAt: new Date('2027-01-15T14:00:00.000Z') },
    ]);
    const noPhone = await service.create(body({ guestPhone: null, releaseAt: null }));
    expect(repository.phonePurges.get(noPhone.id)).toBeNull();
    expect(nightLock.windows[1]).toEqual({ startsAt: new Date(body().startsAt), endsAt: new Date(body().startsAt) });
  });

  it('refuses unknown or inactive seats', async () => {
    await expect(service.create(body({ tableSeatIds: [OFF] }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(service.create(body({ tableSeatIds: [T1, '44444444-4444-4444-8444-444444444444'] }))).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(repository.rows.size).toBe(0);
  });

  it('refuses a booking over a confirmed whole bar (I-1)', async () => {
    repository.wholeBars = [{ startsAt: new Date('2027-01-15T12:00:00.000Z'), endsAt: new Date('2027-01-15T19:00:00.000Z') }];
    await expect(service.create(body())).rejects.toMatchObject({ code: 'RESERVATION_CONFLICT', status: 409 });
    expect(repository.rows.size).toBe(0);
  });

  it('edits the whole form, replaces the seats and recomputes the purge date', async () => {
    const created = await service.create(body());
    const updated = await service.update(created.id, body({ tableSeatIds: [T2], startsAt: '2027-01-16T13:00:00.000Z', releaseAt: null }));
    expect(updated.seats).toEqual([{ id: T2, label: 'T2' }]);
    expect(repository.phonePurges.get(created.id)).toEqual(new Date(Date.parse('2027-01-16T13:00:00.000Z') + 30 * DAY_MS));
  });

  it('extends from the release, or from the start without one, and caps it at 12 hours', async () => {
    const withRelease = await service.create(body());
    expect((await service.extend(withRelease.id, 30)).releaseAt).toBe('2027-01-15T14:30:00.000Z');
    const noRelease = await service.create(body({ releaseAt: null }));
    expect((await service.extend(noRelease.id, 15)).releaseAt).toBe('2027-01-15T13:15:00.000Z');
    const late = await service.create(body({ releaseAt: '2027-01-16T00:30:00.000Z' }));
    await expect(service.extend(late.id, 60)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('refuses an extension that would reach a whole bar', async () => {
    const created = await service.create(body());
    repository.wholeBars = [{ startsAt: new Date('2027-01-15T14:45:00.000Z'), endsAt: new Date('2027-01-15T20:00:00.000Z') }];
    await expect(service.extend(created.id, 60)).rejects.toMatchObject({ code: 'RESERVATION_CONFLICT' });
    expect(repository.rows.get(created.id)?.releaseAt).toEqual(new Date('2027-01-15T14:00:00.000Z'));
  });

  it('cancels once; later writes on a cancelled booking are not open', async () => {
    const created = await service.create(body());
    expect((await service.cancel(created.id)).status).toBe('cancelled');
    for (const write of [() => service.cancel(created.id), () => service.extend(created.id, 30), () => service.update(created.id, body())]) {
      await expect(write()).rejects.toMatchObject({ code: 'RESERVATION_NOT_OPEN', errorData: { reason: 'not_pending' } });
    }
  });

  it('sends whole-bar rows to the owner routes and 404s unknown ids', async () => {
    const wholeBar = await service.create(body());
    const row = repository.rows.get(wholeBar.id);
    if (row) row.scope = 'whole_bar';
    for (const write of [() => service.cancel(wholeBar.id), () => service.extend(wholeBar.id, 30), () => service.update(wholeBar.id, body())]) {
      await expect(write()).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    }
    await expect(service.cancel('missing')).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('lists bookings starting in [from, to)', async () => {
    const inside = await service.create(body());
    await service.create(body({ startsAt: '2027-01-16T00:00:00.000Z', releaseAt: null }));
    const listed = await service.list({ from: '2027-01-15T00:00:00.000Z', to: '2027-01-16T00:00:00.000Z' });
    expect(listed.map((row) => row.id)).toEqual([inside.id]);
  });
  describe('arrive (P-8)', () => {
    const staffId = '55555555-5555-4555-8555-555555555555';

    it('opens a visit on a booked seat with the guest name, marks it arrived, announces after', async () => {
      const created = await service.create(body({ tableSeatIds: [T1, T2] }));
      const result = await service.arrive(created.id, { tableSeatId: T2, staffId });
      expect(result).toMatchObject({ visitId: 'visit-1', headcount: 4, reservation: { status: 'arrived', visitId: 'visit-1' } });
      expect(visitOpener.opened).toEqual([{ tableSeatId: T2, guestLabel: 'คุณเอ', staffId }]);
      expect(visitOpener.announced).toEqual([`${T2}:visit-1`]);
      await expect(service.arrive(created.id, { tableSeatId: T2, staffId })).rejects.toMatchObject({
        code: 'RESERVATION_NOT_OPEN',
      });
    });

    it('refuses a seat outside the booking or inactive, before opening anything', async () => {
      const created = await service.create(body());
      await expect(service.arrive(created.id, { tableSeatId: T2, staffId })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      repository.seats[0] = { id: T1, label: 'T1', isActive: false };
      await expect(service.arrive(created.id, { tableSeatId: T1, staffId })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      expect(visitOpener.opened).toEqual([]);
    });

    it('leaves the booking booked when the seat is in use, and lets a whole bar take any active seat', async () => {
      const created = await service.create(body());
      visitOpener.busySeats = [T1];
      await expect(service.arrive(created.id, { tableSeatId: T1, staffId })).rejects.toMatchObject({ code: 'SEAT_IN_USE' });
      expect(repository.rows.get(created.id)?.status).toBe('booked');
      expect(visitOpener.announced).toEqual([]);

      const row = repository.rows.get(created.id);
      if (row) row.scope = 'whole_bar';
      await expect(service.arrive(created.id, { tableSeatId: T2, staffId })).resolves.toMatchObject({ visitId: 'visit-1' });
    });
  });
});
