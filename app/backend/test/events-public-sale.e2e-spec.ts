import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { FakeStorage } from './fake-storage.js';
import { clearStaffAndVenue, insertStaff } from './staff-session.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const CACHE_HEADER = 'public, max-age=60';
const FILLER_PHONE = '0899999999';

type Body = Record<string, unknown>;

interface ISaleSeed {
  kind: 'ticketed' | 'open';
  title: string;
  ticketPrice: string | null;
  earlyBirdPrice: string | null;
  earlyBirdUntil: Date | null;
  capacity: number | null;
}

/** DR-066 A: each public event row carries its ticket `sale` block, or null when it is not on sale (BRIEF-141 AC 16). */
describe('Public event sale block (e2e, BRIEF-141 AC 16)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(new FakeStorage())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    await insertStaff(dataSource, 'Owner', 'เจ้าของ');
    await seedVenue(dataSource);
  });

  it('AC 16: GET /public/events shows price, early bird, caps and seats left; null when not on sale', async () => {
    const earlyBirdUntil = new Date(Date.now() + DAY_MS);
    const e = await insertEvent({ kind: 'ticketed', title: 'E', ticketPrice: '300.00', earlyBirdPrice: '250.00', earlyBirdUntil, capacity: 80 });
    await insertIssuedTickets(e, 70);
    await insertHeld(e, 7);
    const f = await insertEvent({ kind: 'ticketed', title: 'F', ticketPrice: '300.00', earlyBirdPrice: null, earlyBirdUntil: null, capacity: null });
    const g = await insertEvent({ kind: 'open', title: 'G', ticketPrice: null, earlyBirdPrice: null, earlyBirdUntil: null, capacity: null });
    const h = await insertEvent({ kind: 'ticketed', title: 'H', ticketPrice: '300.00', earlyBirdPrice: null, earlyBirdUntil: null, capacity: 6 });
    await insertIssuedTickets(h, 6);
    await dataSource.query(`UPDATE event SET capacity = 5 WHERE id = $1`, [h]);

    const response = await request(app.getHttpServer()).get('/api/public/events').expect(200);
    expect(response.headers['cache-control']).toBe(CACHE_HEADER);
    const rows = response.body.data as Body[];
    expect(rowOf(rows, e)).toMatchObject({
      sale: {
        price: '300.00',
        earlyBirdPrice: '250.00',
        earlyBirdUntil: earlyBirdUntil.toISOString(),
        maxPerOrder: 6,
        maxPerPhone: 10,
        available: 3,
      },
    });
    expect(rowOf(rows, f)).toMatchObject({ sale: null });
    expect(rowOf(rows, g)).toMatchObject({ sale: null });
    expect(rowOf(rows, h)).toMatchObject({ sale: { available: 0 } });
  });

  function rowOf(rows: Body[], id: string): Body {
    const row = rows.find((candidate) => candidate.id === id);
    assert(row, `event ${id} is listed`);
    return row;
  }

  async function insertEvent(seed: ISaleSeed): Promise<string> {
    const startsAt = new Date(Date.now() + 10 * DAY_MS);
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, early_bird_price, early_bird_until,
                          capacity, max_per_order, max_per_phone)
       VALUES ($1, $2, $3, $4, 'published', $5, $6, $7, $8, 6, 10) RETURNING id`,
      [
        seed.kind,
        seed.title,
        startsAt,
        new Date(startsAt.getTime() + 5 * HOUR_MS),
        seed.ticketPrice,
        seed.earlyBirdPrice,
        seed.earlyBirdUntil,
        seed.capacity,
      ],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  async function insertHold(eventId: string, qty: number, status: 'held' | 'paid'): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, phone_purge_at)
       VALUES ($1, 'Seeded buyer', $2, now(), $3::int, 300.00, $3::int * 300.00, 'x', now() + interval '10 minutes', $4,
               now() + interval '30 days')
       RETURNING id`,
      [eventId, FILLER_PHONE, qty, status],
    );
    const id = rows[0]?.id;
    assert(id, 'hold inserted');
    return id;
  }

  async function insertHeld(eventId: string, qty: number): Promise<void> {
    await insertHold(eventId, qty, 'held');
  }

  /** Issued tickets, as BRIEF-140 §6: one paid hold and `count` ticket rows. */
  async function insertIssuedTickets(eventId: string, count: number): Promise<void> {
    const paidId = await insertHold(eventId, count, 'paid');
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code)
       SELECT $1::uuid, $2, md5($1::uuid::text || i::text) || md5((i + 1000)::text), 'T' || lpad(i::text, 5, '0')
         FROM generate_series(1, $3::int) AS i`,
      [eventId, paidId, count],
    );
  }
});
