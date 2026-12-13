import './set-auth-env.js';
import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Job, Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { bullConnection } from '../src/providers/queue/bull-connection.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const QUEUE = 'reservation-phone-purge';

type Row = Record<string, unknown>;

interface ISeededRow {
  status: string;
  source: string;
  phone: string | null;
  purgeInDays: number | null;
  staffId: string | null;
}

/** set-auth-env.ts always sets REDIS_URL; the e2e gate points it at its own Redis. */
function testRedisUrl(): string {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error('REDIS_URL missing');
  return url;
}

describe('Phone purge job (e2e, BRIEF-101 AC 10-11)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const queue = new Queue(QUEUE, { connection: bullConnection(testRedisUrl()) });

  beforeAll(async () => {
    app = await bootApp();
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
    await queue.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('AC 10: clears every phone past its purge date, keeps the rest of the row and the future rows, logs only the count', async () => {
    const staffId = await insertStaff(dataSource, 'Owner', 'เจ้าของ');
    const past = [
      await seed({ status: 'requested', source: 'guest', phone: '0800000001', purgeInDays: -1, staffId: null }),
      await seed({ status: 'booked', source: 'staff', phone: '0800000002', purgeInDays: -1, staffId }),
      await seed({ status: 'cancelled', source: 'guest', phone: '0800000003', purgeInDays: -1, staffId: null }),
    ];
    const future = await seed({ status: 'requested', source: 'guest', phone: '0800000004', purgeInDays: 1, staffId: null });
    const noPhone = await seed({ status: 'booked', source: 'staff', phone: null, purgeInDays: null, staffId });
    const before = new Map<string, Row>();
    for (const id of past) before.set(id, await kept(id));
    const messages = captureLogs();

    const { PhonePurgeProcessor } = await import('../src/modules/events/infrastructure/queue/phone-purge.processor.js');
    await app.get(PhonePurgeProcessor).process(new Job(queue, 'purge', {}));

    for (const id of past) {
      expect(await phoneOf(id)).toBeNull();
      expect(await kept(id)).toEqual(before.get(id));
    }
    expect(await phoneOf(future)).toBe('0800000004');
    expect(await phoneOf(noPhone)).toBeNull();
    expect(messages.some((message) => message.includes('reservation.phones_purged count=3'))).toBe(true);
    for (const digits of ['0800000001', '0800000002', '0800000003', '0800000004']) {
      expect(messages.filter((message) => message.includes(digits))).toEqual([]);
    }
  });

  it('AC 11: two boots leave exactly one daily scheduler at 04:00 Bangkok with 3 attempts', async () => {
    await app.close();
    app = await bootApp();
    await app.close();
    app = await bootApp();
    dataSource = app.get(DataSource);

    const schedulers = await queue.getJobSchedulers();
    expect(schedulers).toHaveLength(1);
    expect(schedulers[0]).toMatchObject({ key: QUEUE, pattern: '0 4 * * *', tz: 'Asia/Bangkok' });
    expect(schedulers[0]?.template?.opts).toMatchObject({ attempts: 3 });
  });

  it('BRIEF-141 AC 15: also clears ticket buyer phones past their purge date; reservation phones purge as before', async () => {
    const eventId = await seedEvent();
    const dueHold = await seedHold(eventId, '0810000141', -1);
    const futureHold = await seedHold(eventId, '0810000142', 1);
    const dueReservation = await seed({ status: 'requested', source: 'guest', phone: '0800000005', purgeInDays: -1, staffId: null });
    const messages = captureLogs();

    const { PhonePurgeProcessor } = await import('../src/modules/events/infrastructure/queue/phone-purge.processor.js');
    await app.get(PhonePurgeProcessor).process(new Job(queue, 'purge', {}));

    expect(await holdPhoneOf(dueHold)).toBeNull();
    expect(await holdPhoneOf(futureHold)).toBe('0810000142');
    expect(await phoneOf(dueReservation)).toBeNull();
    expect(messages.some((message) => message.includes('reservation.phones_purged count=1'))).toBe(true);
    for (const digits of ['0810000141', '0810000142', '0800000005']) {
      expect(messages.filter((message) => message.includes(digits))).toEqual([]);
    }
  });

  async function seedEvent(): Promise<string> {
    const startsAt = new Date(Date.now() - 31 * DAY_MS);
    const inserted: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, capacity)
       VALUES ('ticketed', 'Past night', $1, $2, 'published', 300.00, 80) RETURNING id`,
      [startsAt, new Date(startsAt.getTime() + 5 * 60 * 60 * 1000)],
    );
    const id = inserted[0]?.id;
    if (!id) throw new Error('event insert failed');
    return id;
  }

  async function seedHold(eventId: string, phone: string, purgeInDays: number): Promise<string> {
    const inserted: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, phone_purge_at)
       VALUES ($1, 'ผู้ซื้อ', $2, now(), 1, 300.00, 300.00, 'x', now() + interval '10 minutes', 'paid', $3) RETURNING id`,
      [eventId, phone, new Date(Date.now() + purgeInDays * DAY_MS)],
    );
    const id = inserted[0]?.id;
    if (!id) throw new Error('ticket_hold insert failed');
    return id;
  }

  async function holdPhoneOf(id: string): Promise<string | null> {
    const rows: Array<{ buyer_phone: string | null }> = await dataSource.query(
      `SELECT buyer_phone FROM ticket_hold WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error('ticket_hold missing');
    return row.buyer_phone;
  }

  async function bootApp(): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const created = moduleRef.createNestApplication();
    configureApp(created);
    await created.init();
    return created;
  }

  function captureLogs(): string[] {
    const messages: string[] = [];
    const write = (message: unknown): void => {
      messages.push(String(message));
    };
    vi.spyOn(Logger.prototype, 'log').mockImplementation(write);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(write);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(write);
    return messages;
  }

  async function seed(row: ISeededRow): Promise<string> {
    const startsAt = new Date(Date.now() - 31 * DAY_MS);
    const purgeAt = row.purgeInDays === null ? null : new Date(Date.now() + row.purgeInDays * DAY_MS);
    const inserted: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO reservation (scope, source, status, starts_at, guest_name, guest_phone, headcount, phone_purge_at, created_by, updated_by)
       VALUES ('seats', $1, $2, $3, 'ทดสอบ', $4, 2, $5, $6, $6) RETURNING id`,
      [row.source, row.status, startsAt, row.phone, purgeAt, row.staffId],
    );
    const id = inserted[0]?.id;
    if (!id) throw new Error('reservation insert failed');
    return id;
  }

  async function phoneOf(id: string): Promise<string | null> {
    const rows: Array<{ guest_phone: string | null }> = await dataSource.query(
      `SELECT guest_phone FROM reservation WHERE id = $1`,
      [id],
    );
    return rows[0]?.guest_phone ?? null;
  }

  /** Every column the purge must leave alone (only `guest_phone` and `updated_at` may move). */
  async function kept(id: string): Promise<Row> {
    const rows: Row[] = await dataSource.query(
      `SELECT to_json(phone_purge_at) #>> '{}' AS phone_purge_at, status, source, guest_name, created_by, updated_by,
              scope, to_json(starts_at) #>> '{}' AS starts_at, headcount, note, to_json(created_at) #>> '{}' AS created_at
         FROM reservation WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error('reservation missing');
    return row;
  }
});
