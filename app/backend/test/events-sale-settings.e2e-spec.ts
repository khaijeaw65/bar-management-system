import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

type Body = Record<string, unknown>;

/** Midnight UTC `days` from today, so event times never rot into the past. */
function dayAhead(days: number): number {
  const today = new Date();
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) + days * DAY_MS;
}

function at(day: number, hourUtc: number): string {
  return new Date(day + hourUtc * HOUR_MS).toISOString();
}

// 20:00 Bangkok (13:00 UTC) ten days ahead; early bird ends five days ahead.
const STARTS_AT = at(dayAhead(10), 13);
const ENDS_AT = at(dayAhead(10), 18);
const EARLY_BIRD_UNTIL = at(dayAhead(5), 13);

const SALE_VALUES = {
  ticketPrice: '300.00',
  earlyBirdPrice: '250.00',
  earlyBirdUntil: EARLY_BIRD_UNTIL,
  capacity: 80,
  maxPerOrder: 6,
  maxPerPhone: 10,
};

const SALE_COLUMNS = `ticket_price, early_bird_price, early_bird_until, capacity, max_per_order, max_per_phone`;

describe('Event sale settings (e2e, BRIEF-140 AC 3-7)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await clearTicketsAndStaff();
    await app.close();
  });

  beforeEach(async () => {
    await clearTicketsAndStaff();
    await app.get(RedisService).client.flushdb();
    // PermissionsGuard enforces only once an Owner exists.
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await seedVenue(dataSource);
  });

  it('AC 3: creates a ticketed event with the six sale values and zero counts', async () => {
    const created = await call('post', '/events').send(await ticketedBody(SALE_VALUES)).expect(201);

    expect(created.body.data).toMatchObject({ ...SALE_VALUES, ticketsSold: 0, ticketsHeld: 0 });
    expect(await storedSale(created.body.data.id as string)).toEqual({
      ticket_price: '300.00',
      early_bird_price: '250.00',
      early_bird_until: new Date(EARLY_BIRD_UNTIL),
      capacity: 80,
      max_per_order: 6,
      max_per_phone: 10,
    });
  });

  it('AC 4: a PATCH without any sale key keeps the stored sale values', async () => {
    const event = await createTicketed();
    const before = await storedSale(event.id as string);

    const patched = await call('patch', `/events/${event.id as string}`)
      .send(await ticketedBody({ title: 'Vinyl Night vol.4 (แก้)' }))
      .expect(200);

    expect(patched.body.data).toMatchObject({ title: 'Vinyl Night vol.4 (แก้)', ...SALE_VALUES });
    expect(await storedSale(event.id as string)).toEqual(before);
  });

  it('AC 5: seats below sold + unexpired holds are refused with the counts; equal is saved', async () => {
    const event = await createTicketed();
    await insertSales(event.id as string);
    const before = await storedSale(event.id as string);

    const refused = await call('patch', `/events/${event.id as string}`)
      .send(await ticketedBody({ capacity: 60 }))
      .expect(400);
    expect(refused.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)',
      data: { field: 'capacity', minimum: 72, sold: 68, held: 4 },
    });
    expect(await storedSale(event.id as string)).toEqual(before);

    const saved = await call('patch', `/events/${event.id as string}`)
      .send(await ticketedBody({ capacity: 72 }))
      .expect(200);
    expect(saved.body.data).toMatchObject({ capacity: 72, ticketsSold: 68, ticketsHeld: 4 });
    expect((await storedSale(event.id as string)).capacity).toBe(72);
  });

  it('AC 6: each body that breaks a sale rule is refused on create and on edit, and nothing is written', async () => {
    const invalid = await invalidSaleBodies();

    const countBefore = await eventCount();
    for (const body of invalid) {
      const response = await call('post', '/events').send(body).expect(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await eventCount()).toBe(countBefore);

    // A fresh event with every sale field null, so nothing stored fills a gap in the body.
    const fresh = (await call('post', '/events').send(await ticketedBody()).expect(201)).body.data as Body;
    expect(fresh).toMatchObject({ ticketPrice: null, earlyBirdPrice: null, earlyBirdUntil: null, capacity: null });
    const rowBefore = await storedRow(fresh.id as string);
    for (const body of invalid) {
      const response = await call('patch', `/events/${fresh.id as string}`).send(body).expect(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await storedRow(fresh.id as string)).toEqual(rowBefore);
  });

  it('AC 7: list and detail carry the sale fields and counts; an open event carries nulls, its caps and zeros', async () => {
    const ticketed = await createTicketed();
    await insertSales(ticketed.id as string);
    await call('patch', `/events/${ticketed.id as string}`).send(await ticketedBody({ capacity: 72 })).expect(200);
    const open = (await call('post', '/events').send(await openBody()).expect(201)).body.data as Body;

    const expectedTicketed = { ...SALE_VALUES, capacity: 72, ticketsSold: 68, ticketsHeld: 4 };
    const expectedOpen = {
      ticketPrice: null,
      earlyBirdPrice: null,
      earlyBirdUntil: null,
      capacity: null,
      maxPerOrder: 6,
      maxPerPhone: 10,
      ticketsSold: 0,
      ticketsHeld: 0,
    };

    const list = (await call('get', '/events').expect(200)).body.data as Body[];
    expect(list.find((row) => row.id === ticketed.id)).toMatchObject(expectedTicketed);
    expect(list.find((row) => row.id === open.id)).toMatchObject(expectedOpen);

    const detail = await call('get', `/events/${ticketed.id as string}`).expect(200);
    expect(detail.body.data).toMatchObject(expectedTicketed);
    const openDetail = await call('get', `/events/${open.id as string}`).expect(200);
    expect(openDetail.body.data).toMatchObject(expectedOpen);
  });

  function call(method: 'get' | 'post' | 'patch', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${accessToken}` });
  }

  async function categoryId(name: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM event_category WHERE name = $1`, [name]);
    const id = rows[0]?.id;
    assert(id, `category ${name} is seeded`);
    return id;
  }

  /** The whole form as the editor sends it today, plus `extra` (sale keys or overrides). */
  async function ticketedBody(extra: Body = {}): Promise<Body> {
    return {
      kind: 'ticketed',
      categoryId: await categoryId('DJ'),
      title: 'Vinyl Night vol.4',
      posterKey: null,
      description: null,
      startsAt: STARTS_AT,
      endsAt: ENDS_AT,
      performer: 'DJ Mod',
      performerFee: null,
      ...extra,
    };
  }

  async function openBody(): Promise<Body> {
    return { ...(await ticketedBody()), kind: 'open', title: 'Open Night' };
  }

  async function createTicketed(): Promise<Body> {
    return (await call('post', '/events').send(await ticketedBody(SALE_VALUES)).expect(201)).body.data as Body;
  }

  async function invalidSaleBodies(): Promise<Body[]> {
    return [
      await ticketedBody({ ticketPrice: '300.00', earlyBirdPrice: '250.00' }),
      await ticketedBody({ ticketPrice: '300.00', earlyBirdUntil: EARLY_BIRD_UNTIL }),
      await ticketedBody({ ticketPrice: '300.00', earlyBirdPrice: '300.00', earlyBirdUntil: EARLY_BIRD_UNTIL }),
      await ticketedBody({ ticketPrice: '300.00', earlyBirdPrice: '250.00', earlyBirdUntil: STARTS_AT }),
      await ticketedBody({ maxPerOrder: 11, maxPerPhone: 10 }),
      await ticketedBody({ maxPerOrder: 0 }),
      await ticketedBody({ maxPerPhone: 51 }),
      await ticketedBody({ capacity: 0 }),
      { ...(await openBody()), ticketPrice: '100.00' },
    ];
  }

  /**
   * 68 sold (one paid hold) · one unexpired held hold of 4 · one expired held hold of 3 · one
   * unexpired rejected hold of 2. Only the 68 tickets and the hold of 4 count.
   */
  async function insertSales(eventId: string): Promise<void> {
    const holds: Array<{ id: string; status: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, phone_purge_at)
       VALUES
         ($1, 'Paid buyer', now(), 68, 300.00, 20400.00, 'x', now() + interval '10 minutes', 'paid', now() + interval '30 days'),
         ($1, 'Held buyer', now(), 4, 300.00, 1200.00, 'x', now() + interval '10 minutes', 'held', now() + interval '30 days'),
         ($1, 'Late buyer', now(), 3, 300.00, 900.00, 'x', now() - interval '1 minute', 'held', now() + interval '30 days'),
         ($1, 'Bad slip', now(), 2, 300.00, 600.00, 'x', now() + interval '10 minutes', 'rejected', now() + interval '30 days')
       RETURNING id, status`,
      [eventId],
    );
    const paid = holds.find((hold) => hold.status === 'paid');
    assert(paid, 'the paid hold is inserted');
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code)
       SELECT $1, $2, md5(i::text) || md5((i + 1000)::text), 'T' || lpad(i::text, 5, '0')
         FROM generate_series(1, 68) AS i`,
      [eventId, paid.id],
    );
  }

  async function storedSale(eventId: string): Promise<Record<string, unknown>> {
    const rows: Array<Record<string, unknown>> = await dataSource.query(
      `SELECT ${SALE_COLUMNS} FROM event WHERE id = $1`,
      [eventId],
    );
    const row = rows[0];
    assert(row, `event ${eventId} exists`);
    return row;
  }

  async function storedRow(eventId: string): Promise<Record<string, unknown>> {
    const rows: Array<Record<string, unknown>> = await dataSource.query(`SELECT * FROM event WHERE id = $1`, [eventId]);
    const row = rows[0];
    assert(row, `event ${eventId} exists`);
    return row;
  }

  async function eventCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM event`);
    return Number(rows[0]?.count);
  }

  /** Ticket rows go before clearStaffAndVenue (they point at event); the tables exist only once migrated. */
  async function clearTicketsAndStaff(): Promise<void> {
    for (const table of ['ticket', 'ticket_hold']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      if (found?.reg) await dataSource.query(`DELETE FROM ${table}`);
    }
    await clearStaffAndVenue(dataSource);
  }
});
