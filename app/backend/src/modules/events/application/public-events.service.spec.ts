import { beforeEach, describe, expect, it } from 'vitest';
import { asStorage, FakeStorage } from '../../../../test/fake-storage.js';
import type { IBookingSettings, IEventWindow, IPublicEventRow, IPublicPhotoRow, IPublicVenueRow } from '../domain/events.types.js';
import { IPublicEventsReader } from '../domain/ports/public-events.reader.port.js';
import { IVenueBookingSettings } from '../domain/ports/venue-booking-settings.port.js';
import { EventPhotoService } from './event-photo.service.js';
import { PublicEventsService } from './public-events.service.js';

// 2027-01-31 23:30 Bangkok — still business day 2027-01-31 (06:00 cut-off): month boundaries are where this matters.
const NOW = new Date('2027-01-31T16:30:00.000Z');

class MemoryReader extends IPublicEventsReader {
  public starts: Date[] = [];
  public lastWindow: IEventWindow | null = null;
  public photos: IPublicPhotoRow[] = [];
  public events: IPublicEventRow[] = [];

  public async venue(): Promise<IPublicVenueRow | null> {
    return {
      name: 'Bar',
      tagline: null,
      aboutText: null,
      coverPhotoKey: null,
      address: null,
      mapUrl: null,
      phone: null,
      lineOaUrl: null,
      email: null,
      socials: null,
      hours: null,
      gettingHereNote: null,
      privacyNotice: null,
    };
  }

  public async activePhotos(): Promise<IPublicPhotoRow[]> {
    return this.photos;
  }

  public async upcomingEvents(): Promise<IPublicEventRow[]> {
    return this.events;
  }

  public async wholeBarStarts(window: IEventWindow): Promise<Date[]> {
    this.lastWindow = window;
    return this.starts;
  }
}

class FixedBookingSettings extends IVenueBookingSettings {
  public async bookingSettings(): Promise<IBookingSettings> {
    return { depositPerHead: null, bookingShowBeforeMin: 60, bookingHorizonMonths: 6 };
  }

  public async updateBookingSettings(): Promise<void> {
    throw new Error('not used');
  }

  public async businessDayCutoff(): Promise<string> {
    return '06:00';
  }
}

describe('PublicEventsService', () => {
  let reader: MemoryReader;
  let storage: FakeStorage;
  let service: PublicEventsService;

  beforeEach(() => {
    reader = new MemoryReader();
    storage = new FakeStorage();
    service = new PublicEventsService(
      reader,
      new EventPhotoService(asStorage(storage)),
      new FixedBookingSettings(),
      { now: () => NOW },
    );
  });

  it('reads the month from cut-off to cut-off and lists business dates once, sorted', async () => {
    reader.starts = [
      new Date('2027-03-20T13:00:00.000Z'),
      new Date('2027-03-10T13:00:00.000Z'),
      // 02:00 Bangkok on the 11th is still business day the 10th.
      new Date('2027-03-10T19:00:00.000Z'),
    ];
    const result = await service.wholeBarAvailability({ month: '2027-03' });
    expect(result).toEqual({ month: '2027-03', closedDates: ['2027-03-10', '2027-03-20'] });
    expect(reader.lastWindow).toEqual({
      startsAt: new Date('2027-02-28T23:00:00.000Z'),
      endsAt: new Date('2027-03-31T23:00:00.000Z'),
    });
  });

  it('opens the current month through the horizon, refuses earlier months and later ones', async () => {
    await expect(service.wholeBarAvailability({ month: '2027-01' })).resolves.toMatchObject({ month: '2027-01' });
    await expect(service.wholeBarAvailability({ month: '2027-07' })).resolves.toMatchObject({ month: '2027-07' });
    await expect(service.wholeBarAvailability({ month: '2026-12' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    await expect(service.wholeBarAvailability({ month: '2027-08' })).rejects.toMatchObject({
      code: 'RESERVATION_NOT_OPEN',
      status: 409,
      errorData: { reason: 'beyond_horizon' },
    });
  });

  it('shows the sale block of a ticketed event with price and seats, null otherwise (DR-066, BRIEF-141 P-8)', async () => {
    const ticketed = publicRow({ id: 'e', ticketCounts: { sold: 70, held: 7 } });
    reader.events = [
      ticketed,
      publicRow({ id: 'f', capacity: null }),
      publicRow({ id: 'g', kind: 'open', ticketPrice: null, capacity: null }),
      publicRow({ id: 'h', capacity: 5, earlyBirdPrice: null, earlyBirdUntil: null, ticketCounts: { sold: 6, held: 0 } }),
    ];

    const events = await service.events();

    expect(events.map((event) => [event.id, event.sale])).toEqual([
      [
        'e',
        {
          price: '300.00',
          earlyBirdPrice: '250.00',
          earlyBirdUntil: '2027-02-05T13:00:00.000Z',
          maxPerOrder: 6,
          maxPerPhone: 10,
          available: 3,
        },
      ],
      ['f', null],
      ['g', null],
      ['h', { price: '300.00', earlyBirdPrice: null, earlyBirdUntil: null, maxPerOrder: 6, maxPerPhone: 10, available: 0 }],
    ]);
  });

  it('leaves out a gallery photo it cannot sign', async () => {
    reader.photos = [{ id: 'p1', photoKey: 'venue/gallery/a.jpg' }];
    storage.failRead = true;
    expect((await service.venue()).photos).toEqual([]);
  });
});

function publicRow(patch: Partial<IPublicEventRow>): IPublicEventRow {
  return {
    id: 'e',
    kind: 'ticketed',
    categoryName: null,
    title: 'Vinyl Night',
    posterKey: null,
    description: null,
    startsAt: new Date('2027-02-10T13:00:00.000Z'),
    endsAt: new Date('2027-02-10T18:00:00.000Z'),
    performer: null,
    ticketPrice: '300.00',
    earlyBirdPrice: '250.00',
    earlyBirdUntil: new Date('2027-02-05T13:00:00.000Z'),
    capacity: 80,
    maxPerOrder: 6,
    maxPerPhone: 10,
    ticketCounts: { sold: 0, held: 0 },
    ...patch,
  };
}
