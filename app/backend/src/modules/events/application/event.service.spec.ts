import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventStatus, EventWrite } from '@bar/contracts';
import { asStorage, FakeStorage } from '../../../../test/fake-storage.js';
import type {
  IEventCategory,
  IEventCategoryPatch,
  IEventFields,
  IEventRecord,
  IEventView,
  IEventWindow,
  ITicketCounts,
} from '../domain/events.types.js';
import { IEventCategoryRepository } from '../domain/ports/event-category.repository.port.js';
import { IEventRepository } from '../domain/ports/event.repository.port.js';
import { IReservationNightLock } from '../domain/ports/reservation-night-lock.port.js';
import { EventPhotoService } from './event-photo.service.js';
import { EventService } from './event.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
}));

const NOW = new Date('2026-12-11T10:00:00.000Z');
const TMP_KEY = 'tmp/0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11.jpg';

class MemoryEventRepository extends IEventRepository {
  public readonly rows = new Map<string, IEventRecord>();
  public wholeBar: IEventWindow[] = [];
  public counts: ITicketCounts = { sold: 0, held: 0 };
  public writes = 0;

  public async list(status: EventStatus | undefined): Promise<IEventView[]> {
    return [...this.rows.values()]
      .filter((row) => status === undefined || row.status === status)
      .map((row) => ({ ...row, ticketCounts: this.counts }));
  }

  public async findById(id: string): Promise<IEventView | null> {
    const row = this.rows.get(id);
    return row ? { ...row, ticketCounts: this.counts } : null;
  }

  public async lockById(id: string): Promise<IEventRecord | null> {
    return this.rows.get(id) ?? null;
  }

  public async insert(id: string, fields: IEventFields): Promise<void> {
    this.writes += 1;
    this.rows.set(id, this.record(id, fields, 'draft'));
  }

  public async update(id: string, fields: IEventFields): Promise<void> {
    this.writes += 1;
    const current = this.rows.get(id);
    if (!current) throw new Error('missing');
    this.rows.set(id, this.record(id, fields, current.status));
  }

  public async markPublished(id: string): Promise<void> {
    this.writes += 1;
    const current = this.rows.get(id);
    if (!current) throw new Error('missing');
    this.rows.set(id, { ...current, status: 'published' });
  }

  public async insertPrivate(): Promise<string> {
    throw new Error('private events belong to whole-bar bookings');
  }

  public async lockByReservation(): Promise<IEventRecord | null> {
    throw new Error('private events belong to whole-bar bookings');
  }

  public async moveTimes(): Promise<void> {
    throw new Error('private events belong to whole-bar bookings');
  }

  public async markCancelled(): Promise<void> {
    throw new Error('private events belong to whole-bar bookings');
  }

  public async overlapsWholeBarBooking(window: IEventWindow): Promise<boolean> {
    return this.wholeBar.some((booking) => booking.startsAt <= window.endsAt && window.startsAt < booking.endsAt);
  }

  public async ticketCounts(): Promise<ITicketCounts> {
    return this.counts;
  }

  private record(id: string, fields: IEventFields, status: EventStatus): IEventRecord {
    return { id, ...fields, categoryName: null, status, createdAt: NOW, updatedAt: NOW };
  }
}

class RecordingNightLock extends IReservationNightLock {
  public readonly windows: IEventWindow[] = [];

  public async acquire(window: IEventWindow): Promise<void> {
    this.windows.push({ startsAt: window.startsAt, endsAt: window.endsAt });
  }
}

class MemoryCategoryRepository extends IEventCategoryRepository {
  public readonly rows = new Map<string, IEventCategory>([
    ['live', { id: 'live', name: 'Live', sortOrder: 1, isActive: true }],
    ['old', { id: 'old', name: 'Old', sortOrder: 2, isActive: false }],
  ]);

  public async list(): Promise<IEventCategory[]> {
    return [...this.rows.values()];
  }

  public async findById(id: string): Promise<IEventCategory | null> {
    return this.rows.get(id) ?? null;
  }

  public async lockById(id: string): Promise<IEventCategory | null> {
    return this.rows.get(id) ?? null;
  }

  public async insert(): Promise<IEventCategory> {
    throw new Error('not used');
  }

  public async update(_id: string, _patch: IEventCategoryPatch): Promise<IEventCategory> {
    throw new Error('not used');
  }
}

function body(overrides: Partial<EventWrite> = {}): EventWrite {
  return {
    kind: 'open',
    categoryId: 'live',
    title: 'DJ Night',
    posterKey: null,
    description: null,
    startsAt: '2027-01-15T14:00:00.000Z',
    endsAt: '2027-01-15T19:00:00.000Z',
    performer: null,
    performerFee: '3000.00',
    ...overrides,
  };
}

function stored(events: MemoryEventRepository, id: string): IEventRecord {
  const row = events.rows.get(id);
  if (!row) throw new Error(`no event ${id}`);
  return row;
}

describe('EventService', () => {
  let events: MemoryEventRepository;
  let storage: FakeStorage;
  let nightLock: RecordingNightLock;
  let service: EventService;

  beforeEach(() => {
    events = new MemoryEventRepository();
    storage = new FakeStorage();
    nightLock = new RecordingNightLock();
    service = new EventService(
      events,
      new MemoryCategoryRepository(),
      new EventPhotoService(asStorage(storage)),
      nightLock,
    );
  });

  it('creates a draft and copies an uploaded poster into events/<id>/', async () => {
    storage.upload(TMP_KEY, 1024, 'image/jpeg');
    const created = await service.create(body({ posterKey: TMP_KEY }));
    expect(created.status).toBe('draft');
    expect(created.posterKey).toMatch(new RegExp(`^events/${created.id}/`));
    expect(storage.keys('tmp/')).toEqual([]);
  });

  it('refuses an inactive or unknown category, and a poster key that is not an upload', async () => {
    await expect(service.create(body({ categoryId: 'old' }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(service.create(body({ categoryId: 'nope' }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(service.create(body({ posterKey: 'events/x/y.jpg' }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(events.rows.size).toBe(0);
  });

  it('keeps an unchanged deactivated category on PATCH', async () => {
    const created = await service.create(body());
    events.rows.set(created.id, { ...stored(events, created.id), categoryId: 'old' });
    await expect(service.update(created.id, body({ categoryId: 'old', title: 'Renamed' }))).resolves.toMatchObject({
      title: 'Renamed',
    });
  });

  it('blocks a ticketed event over a confirmed whole-bar booking, not an open one, and drops the copied poster', async () => {
    events.wholeBar = [{ startsAt: new Date('2027-01-15T12:00:00.000Z'), endsAt: new Date('2027-01-15T20:00:00.000Z') }];
    storage.upload(TMP_KEY, 1024, 'image/jpeg');
    await expect(service.create(body({ kind: 'ticketed', posterKey: TMP_KEY }))).rejects.toMatchObject({
      code: 'RESERVATION_CONFLICT',
      status: 409,
    });
    expect(storage.keys('events/')).toEqual([]);
    await expect(service.create(body({ kind: 'open' }))).resolves.toMatchObject({ kind: 'open' });
  });

  it('takes the night locks over the event window for a ticketed check only (P-6)', async () => {
    const ticketed = body({ kind: 'ticketed' });
    const created = await service.create(ticketed);
    await service.publish(created.id);
    await service.create(body({ kind: 'open' }));
    const window = { startsAt: new Date(ticketed.startsAt), endsAt: new Date(ticketed.endsAt) };
    expect(nightLock.windows).toEqual([window, window]);
  });

  it('publishes once; publishing again writes nothing', async () => {
    const created = await service.create(body());
    expect((await service.publish(created.id)).status).toBe('published');
    const writes = events.writes;
    expect((await service.publish(created.id)).status).toBe('published');
    expect(events.writes).toBe(writes);
  });

  it('refuses a kind change on a published event', async () => {
    const created = await service.create(body());
    await service.publish(created.id);
    await expect(service.update(created.id, body({ kind: 'ticketed' }))).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
    });
  });

  it.each([
    ['a private event', { kind: 'private' as const }],
    ['a cancelled event', { status: 'cancelled' as const }],
  ])('refuses to edit or publish %s', async (_label, change) => {
    const created = await service.create(body());
    events.rows.set(created.id, { ...stored(events, created.id), ...change });
    await expect(service.update(created.id, body())).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    await expect(service.publish(created.id)).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
  });

  it('keeps the stored poster, removes it on null, and refuses another key', async () => {
    storage.upload(TMP_KEY, 1024, 'image/jpeg');
    const created = await service.create(body({ posterKey: TMP_KEY }));
    const stored = created.posterKey;
    await expect(service.update(created.id, body({ posterKey: stored }))).resolves.toMatchObject({ posterKey: stored });
    await expect(service.update(created.id, body({ posterKey: 'events/other/x.jpg' }))).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    await expect(service.update(created.id, body({ posterKey: null }))).resolves.toMatchObject({ posterKey: null });
    expect(storage.keys('events/')).toEqual([]);
  });

  it('answers 404 for an unknown event', async () => {
    await expect(service.publish('nope')).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  describe('sale settings (BRIEF-140 P-4)', () => {
    const SALE = { ticketPrice: '300.00', capacity: 80, maxPerOrder: 6, maxPerPhone: 10 };

    it('creates with the sale values and shows the ticket counts', async () => {
      events.counts = { sold: 0, held: 0 };
      await expect(service.create(body({ kind: 'ticketed', ...SALE }))).resolves.toMatchObject({
        ...SALE,
        earlyBirdPrice: null,
        earlyBirdUntil: null,
        ticketsSold: 0,
        ticketsHeld: 0,
      });
    });

    it('keeps the stored sale values on a PATCH without sale keys', async () => {
      const created = await service.create(body({ kind: 'ticketed', ...SALE }));
      await expect(service.update(created.id, body({ kind: 'ticketed', title: 'Renamed' }))).resolves.toMatchObject({
        title: 'Renamed',
        ...SALE,
      });
    });

    it('refuses seats below sold + held and writes nothing; equal seats save', async () => {
      const created = await service.create(body({ kind: 'ticketed', ...SALE }));
      events.counts = { sold: 68, held: 4 };
      const writes = events.writes;
      await expect(service.update(created.id, body({ kind: 'ticketed', capacity: 71 }))).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        errorData: { field: 'capacity', minimum: 72, sold: 68, held: 4 },
      });
      expect(events.writes).toBe(writes);
      await expect(service.update(created.id, body({ kind: 'ticketed', capacity: 72 }))).resolves.toMatchObject({
        capacity: 72,
        ticketsSold: 68,
        ticketsHeld: 4,
      });
    });

    it('checks the stored seats too when the body leaves them out', async () => {
      const created = await service.create(body({ kind: 'ticketed', ...SALE }));
      events.counts = { sold: 81, held: 0 };
      await expect(service.update(created.id, body({ kind: 'ticketed' }))).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });

    it('refuses a sale rule on create before anything is written', async () => {
      await expect(service.create(body({ kind: 'open', ticketPrice: '100.00' }))).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
      expect(events.rows.size).toBe(0);
    });
  });
});
