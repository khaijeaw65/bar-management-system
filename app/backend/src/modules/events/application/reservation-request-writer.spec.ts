import type { ReservationRequestWrite } from '@bar/contracts';
import type { IEventWindow } from '../domain/events.types.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import type { IReservationRepository } from '../domain/ports/reservation.repository.port.js';
import type { IVenueBookingSettings } from '../domain/ports/venue-booking-settings.port.js';
import type { IBookingWindow, INewReservationRequest } from '../domain/reservations.types.js';
import { ReservationRequestWriter } from './reservation-request-writer.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const DAY_MS = 24 * 60 * 60 * 1000;
const RECEIVED = new Date('2026-12-12T10:00:00.000Z');

class RecordingLock extends IReservationNightLock {
  public readonly windows: IEventWindow[] = [];

  public async acquire(window: IEventWindow): Promise<void> {
    this.windows.push(window);
  }
}

interface IHarness {
  writer: ReservationRequestWriter;
  lock: RecordingLock;
  inserted: INewReservationRequest[];
  overlapChecks: IBookingWindow[];
}

function harness(wholeBarTaken = false, bookingHorizonMonths = 6): IHarness {
  const inserted: INewReservationRequest[] = [];
  const overlapChecks: IBookingWindow[] = [];
  const lock = new RecordingLock();
  const repository: Pick<IReservationRepository, 'insertRequest' | 'overlapsWholeBar'> = {
    insertRequest: async (request) => {
      inserted.push(request);
      return 'r1';
    },
    overlapsWholeBar: async (window) => {
      overlapChecks.push(window);
      return wholeBarTaken;
    },
  };
  const settings: Pick<IVenueBookingSettings, 'bookingSettings' | 'businessDayCutoff'> = {
    bookingSettings: async () => ({ depositPerHead: null, bookingShowBeforeMin: 30, bookingHorizonMonths }),
    businessDayCutoff: async () => '06:00',
  };
  const writer = new ReservationRequestWriter(
    repository as IReservationRepository,
    lock,
    settings as IVenueBookingSettings,
  );
  return { writer, lock, inserted, overlapChecks };
}

function request(overrides: Partial<ReservationRequestWrite> = {}): ReservationRequestWrite {
  return {
    scope: 'seats',
    startsAt: '2026-12-15T13:00:00.000Z',
    guestName: 'ทดสอบ',
    guestPhone: '0800000001',
    headcount: 4,
    note: '  ',
    consent: true,
    turnstileToken: 'token-1',
    ...overrides,
  };
}

describe('ReservationRequestWriter', () => {
  it('locks the start of a seat request and writes requested fields with consent and purge dates', async () => {
    const h = harness();
    expect(await h.writer.insert(request(), RECEIVED)).toBe('r1');
    const startsAt = new Date('2026-12-15T13:00:00.000Z');
    expect(h.lock.windows).toEqual([{ startsAt, endsAt: startsAt }]);
    expect(h.inserted).toEqual([
      {
        scope: 'seats',
        consentAt: RECEIVED,
        fields: {
          startsAt,
          releaseAt: null,
          endsAt: null,
          guestName: 'ทดสอบ',
          guestPhone: '0800000001',
          headcount: 4,
          note: null,
          phonePurgeAt: new Date(startsAt.getTime() + 30 * DAY_MS),
        },
      },
    ]);
  });

  it('locks a whole-bar request over its window', async () => {
    const h = harness();
    await h.writer.insert(request({ scope: 'whole_bar', endsAt: '2026-12-15T19:00:00.000Z' }), RECEIVED);
    expect(h.lock.windows).toEqual([
      { startsAt: new Date('2026-12-15T13:00:00.000Z'), endsAt: new Date('2026-12-15T19:00:00.000Z') },
    ]);
    expect(h.inserted[0]?.fields.endsAt).toEqual(new Date('2026-12-15T19:00:00.000Z'));
  });

  it('keeps the whole horizon month open and refuses the month after with beyond_horizon', async () => {
    const open = harness(false, 6);
    await open.writer.insert(request({ startsAt: '2027-06-30T13:00:00.000Z' }), RECEIVED);
    expect(open.inserted).toHaveLength(1);
    const closed = harness(false, 6);
    await expect(closed.writer.insert(request({ startsAt: '2027-07-01T13:00:00.000Z' }), RECEIVED)).rejects.toMatchObject({
      code: 'RESERVATION_NOT_OPEN',
      status: 409,
      errorData: { reason: 'beyond_horizon' },
    });
    expect(closed.inserted).toEqual([]);
  });

  it('refuses a request under a confirmed whole bar with 409 RESERVATION_CONFLICT and no data', async () => {
    const h = harness(true);
    await expect(h.writer.insert(request(), RECEIVED)).rejects.toMatchObject({
      code: 'RESERVATION_CONFLICT',
      status: 409,
      errorData: null,
    });
    expect(h.overlapChecks).toHaveLength(1);
    expect(h.inserted).toEqual([]);
  });
});
