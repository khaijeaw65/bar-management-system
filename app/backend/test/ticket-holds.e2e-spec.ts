import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { ITurnstileVerifier } from '../src/modules/events/domain/ports/turnstile-verifier.port.js';
import { promptPayPayload } from '../src/modules/payment/application/promptpay-payload.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff } from './staff-session.js';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const HOLD_MS = 15 * MINUTE_MS;
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const VENUE_PROMPTPAY = '0812345678';
const FILLER_PHONE = '0899999999';
const NOT_ON_SALE = 'ไม่พบอีเวนต์ที่เปิดขายตั๋ว';
const UNKNOWN_EVENT = '00000000-0000-4000-8000-000000000141';

type Body = Record<string, unknown>;
type Outcome = 'pass' | 'fail' | 'unavailable';

/** Scripted bot check (as reservation-requests.e2e-spec.ts): `unavailable` resolves false, as the adapter does on a timeout. */
class ScriptedTurnstileVerifier implements ITurnstileVerifier {
  public next: Outcome = 'pass';
  public calls = 0;

  public async verify(): Promise<boolean> {
    this.calls += 1;
    return this.next === 'pass';
  }
}

interface IEventSeed {
  kind?: 'ticketed' | 'open';
  status?: 'draft' | 'published' | 'cancelled';
  ticketPrice?: string | null;
  earlyBirdPrice?: string | null;
  earlyBirdUntil?: Date | null;
  capacity?: number | null;
  maxPerOrder?: number;
  maxPerPhone?: number;
  endsAt?: Date;
}

interface IHoldSeed {
  phone: string;
  qty: number;
  status: 'held' | 'paid' | 'rejected';
  expiresInMinutes: number;
}

interface IPostOptions {
  ip?: string;
  key?: string;
}

describe('Ticket holds (e2e, BRIEF-141 AC 1-8, 10-14)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ipCounter = 0;
  let phoneCounter = 0;
  const verifier = new ScriptedTurnstileVerifier();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ITurnstileVerifier)
      .useValue(verifier)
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
    verifier.next = 'pass';
    verifier.calls = 0;
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    await insertStaff(dataSource, 'Owner', 'เจ้าของ');
    await seedVenue(dataSource);
    await dataSource.query(`UPDATE venue SET promptpay_id = '${VENUE_PROMPTPAY}', promptpay_id_type = 'mobile'`);
  });

  it('AC 1: a hold for 2 at ฿300.00 is 201 with the amount-locked QR, and the row keeps the normalised phone', async () => {
    const eventId = await insertEvent();
    const requestedAt = Date.now();
    const response = await post(eventId, holdBody('081-234-5678')).expect(201);
    const answeredAt = Date.now();

    expect(response.body.data).toEqual({
      id: expect.any(String),
      eventId,
      qty: 2,
      unitPrice: '300.00',
      amount: '600.00',
      qrPayload: promptPayPayload(VENUE_PROMPTPAY, 'mobile', '600.00'),
      expiresAt: expect.any(String),
      status: 'held',
    });
    const expiresAt = Date.parse(response.body.data.expiresAt as string);
    expect(expiresAt).toBeGreaterThanOrEqual(requestedAt + HOLD_MS - 5000);
    expect(expiresAt).toBeLessThanOrEqual(answeredAt + HOLD_MS + 5000);

    const rows: Body[] = await dataSource.query(
      `SELECT h.buyer_name, h.buyer_phone, h.qty, h.unit_price, h.amount, h.status, h.qr_payload, h.created_by,
              extract(epoch FROM h.expires_at - h.consent_at)::int AS hold_seconds,
              h.phone_purge_at = e.starts_at + interval '30 days' AS purge_after_event,
              to_json(h.consent_at) #>> '{}' AS consent_at
         FROM ticket_hold h JOIN event e ON e.id = h.event_id
        WHERE h.id = $1`,
      [response.body.data.id],
    );
    expect(rows).toHaveLength(1);
    const row = rows[0];
    assert(row, 'the hold row exists');
    expect(row).toMatchObject({
      buyer_name: 'บี',
      buyer_phone: '0812345678',
      qty: 2,
      unit_price: '300.00',
      amount: '600.00',
      status: 'held',
      qr_payload: response.body.data.qrPayload,
      created_by: null,
      hold_seconds: 900,
      purge_after_event: true,
    });
    const consentAt = Date.parse(row.consent_at as string);
    expect(consentAt).toBeGreaterThanOrEqual(requestedAt - 5000);
    expect(consentAt).toBeLessThanOrEqual(answeredAt + 5000);
  });

  it('AC 2: while the early bird runs, the unit price is the early-bird price', async () => {
    const eventId = await insertEvent({ earlyBirdPrice: '250.00', earlyBirdUntil: new Date(Date.now() + DAY_MS) });
    const response = await post(eventId, holdBody(nextPhone())).expect(201);
    expect(response.body.data).toMatchObject({ unitPrice: '250.00', amount: '500.00' });
  });

  it('AC 3: a failed or unavailable bot check is 403 BOT_CHECK_FAILED and writes nothing', async () => {
    const eventId = await insertEvent();
    for (const outcome of ['fail', 'unavailable'] as const) {
      verifier.next = outcome;
      const response = await post(eventId, holdBody(nextPhone())).expect(403);
      expect(response.body.code).toBe('BOT_CHECK_FAILED');
    }
    expect(await holdCount(eventId)).toBe(0);
  });

  it('AC 4: more than max per order is 409 HOLD_LIMIT per_order', async () => {
    const eventId = await insertEvent({ maxPerOrder: 6 });
    const response = await post(eventId, holdBody(nextPhone(), { qty: 7 })).expect(409);
    expect(response.body.code).toBe('HOLD_LIMIT');
    expect(response.body.data).toEqual({ reason: 'per_order', remaining: 6 });
    expect(await holdCount(eventId)).toBe(0);
  });

  it('AC 5: paid and unexpired held holds of the same phone count toward max per phone; expired and rejected do not', async () => {
    const eventId = await insertEvent({ maxPerPhone: 10 });
    await insertHolds(eventId, [
      { phone: '0812345678', qty: 6, status: 'paid', expiresInMinutes: 10 },
      { phone: '0812345678', qty: 3, status: 'held', expiresInMinutes: 10 },
      { phone: '0812345678', qty: 2, status: 'held', expiresInMinutes: -1 },
      { phone: '0812345678', qty: 4, status: 'rejected', expiresInMinutes: 10 },
    ]);

    const response = await post(eventId, holdBody('+66 81 234 5678', { qty: 2 })).expect(409);
    expect(response.body.code).toBe('HOLD_LIMIT');
    expect(response.body.data).toEqual({ reason: 'per_phone', remaining: 1 });
    expect(await holdCount(eventId)).toBe(4);
  });

  it('AC 6: a 6th hold from one phone within the hour is 409 HOLD_LIMIT rate with Retry-After', async () => {
    const eventId = await insertEvent();
    const phone = nextPhone();
    for (let attempt = 0; attempt < 5; attempt += 1) await post(eventId, holdBody(phone, { qty: 1 })).expect(201);

    const response = await post(eventId, holdBody(phone, { qty: 1 })).expect(409);
    expect(response.body.code).toBe('HOLD_LIMIT');
    expect(response.body.data).toEqual({ reason: 'rate', remaining: 0 });
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(await holdCount(eventId)).toBe(5);
  });

  it('AC 7: a 6th public POST from one IP within 10 minutes is 429 RATE_LIMITED before the bot check', async () => {
    const eventId = await insertEvent();
    const ip = '203.0.113.9';
    for (let attempt = 0; attempt < 5; attempt += 1) await post(eventId, holdBody(nextPhone(), { qty: 1 }), { ip });
    const callsBefore = verifier.calls;

    const response = await post(eventId, holdBody(nextPhone(), { qty: 1 }), { ip }).expect(429);
    expect(response.body.code).toBe('RATE_LIMITED');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(verifier.calls).toBe(callsBefore);
  });

  it('AC 8: tickets issued plus unexpired holds leave fewer seats than asked → 409 SOLD_OUT with the seats left', async () => {
    const eventId = await insertEvent({ capacity: 80 });
    await insertIssuedTickets(eventId, 70);
    await insertHolds(eventId, [{ phone: FILLER_PHONE, qty: 7, status: 'held', expiresInMinutes: 10 }]);

    const short = await post(eventId, holdBody(nextPhone(), { qty: 4 })).expect(409);
    expect(short.body.code).toBe('SOLD_OUT');
    expect(short.body.data).toEqual({ available: 3 });

    await dataSource.query(`UPDATE event SET capacity = 77 WHERE id = $1`, [eventId]);
    const none = await post(eventId, holdBody(nextPhone(), { qty: 1 })).expect(409);
    expect(none.body.code).toBe('SOLD_OUT');
    expect(none.body.data).toEqual({ available: 0 });
    expect(await holdCount(eventId)).toBe(2);
  });

  it('AC 10: an event not on sale (or unknown) is 404 NOT_FOUND and writes nothing', async () => {
    const ids = [
      await insertEvent({ status: 'draft' }),
      await insertEvent({ status: 'cancelled' }),
      await insertEvent({ kind: 'open', ticketPrice: null, capacity: null }),
      await insertEvent({ ticketPrice: null }),
      await insertEvent({ capacity: null }),
      await insertEvent({ endsAt: new Date(Date.now() - MINUTE_MS) }),
      UNKNOWN_EVENT,
    ];

    for (const [index, eventId] of ids.entries()) {
      const response = await post(eventId, holdBody(`08200000${String(index + 1).padStart(2, '0')}`)).expect(404);
      expect(response.body.code).toBe('NOT_FOUND');
      expect(response.body.message).toBe(NOT_ON_SALE);
    }
    expect(await allHoldCount()).toBe(0);
  });

  it('AC 11: a confirmed whole-bar booking over the event is 409 RESERVATION_CONFLICT and writes nothing', async () => {
    const startsAt = new Date(Date.now() + 10 * DAY_MS);
    const eventId = await insertEvent();
    await dataSource.query(
      `INSERT INTO reservation (scope, source, starts_at, ends_at, guest_name, headcount, status)
       VALUES ('whole_bar', 'staff', $1, $2, 'เหมาร้าน', 40, 'booked')`,
      [new Date(startsAt.getTime() - HOUR_MS), new Date(startsAt.getTime() + 6 * HOUR_MS)],
    );

    const response = await post(eventId, holdBody(nextPhone())).expect(409);
    expect(response.body.code).toBe('RESERVATION_CONFLICT');
    expect(await holdCount(eventId)).toBe(0);
  });

  it('AC 12: a body that breaks the schema is 400 and uses no IP count', async () => {
    const eventId = await insertEvent();
    const ip = '203.0.113.12';
    const badBodies: Body[] = [
      holdBody(nextPhone(), { consent: false }),
      holdBody(nextPhone(), { buyerName: '   ' }),
      holdBody('abc'),
      holdBody(nextPhone(), { qty: 0 }),
      { ...holdBody(nextPhone()), seat: 'A1' },
    ];
    for (const body of badBodies) {
      const response = await post(eventId, body, { ip }).expect(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect(verifier.calls).toBe(0);

    await post(eventId, holdBody(nextPhone()), { ip }).expect(201);
    expect(await holdCount(eventId)).toBe(1);
  });

  it('AC 13: an Idempotency-Key replays the same hold; the same key with another body is refused', async () => {
    const eventId = await insertEvent();
    const phone = nextPhone();
    const firstKey = '6f1c2a10-0000-4000-8000-000000000001';
    const secondKey = '6f1c2a10-0000-4000-8000-000000000002';

    const first = await post(eventId, holdBody(phone), { key: firstKey }).expect(201);
    const replay = await post(eventId, holdBody(phone), { key: firstKey }).expect(201);
    expect(replay.body.data.id).toBe(first.body.data.id);
    expect(await holdCount(eventId)).toBe(1);

    const reused = await post(eventId, holdBody(phone, { qty: 3 }), { key: firstKey }).expect(409);
    expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const parallel = await Promise.all([
      post(eventId, holdBody(phone), { key: secondKey }),
      post(eventId, holdBody(phone), { key: secondKey }),
    ]);
    expect(parallel.map((response) => response.status)).toEqual([201, 201]);
    expect(parallel[0]?.body.data.id).toBe(parallel[1]?.body.data.id);
    expect(parallel[0]?.body.data.id).not.toBe(first.body.data.id);
    expect(await holdCount(eventId)).toBe(2);

    const otherToken = await post(eventId, holdBody(phone, { turnstileToken: 'ANOTHER.TOKEN' }), { key: firstKey }).expect(201);
    expect(otherToken.body.data.id).toBe(first.body.data.id);
    expect(await holdCount(eventId)).toBe(2);
  });

  it('AC 14: a venue without PromptPay is 409 PROMPTPAY_NOT_SET and writes nothing', async () => {
    const eventId = await insertEvent();
    await dataSource.query(`UPDATE venue SET promptpay_id = NULL`);
    const response = await post(eventId, holdBody(nextPhone())).expect(409);
    expect(response.body.code).toBe('PROMPTPAY_NOT_SET');
    expect(await holdCount(eventId)).toBe(0);
  });

  function holdBody(buyerPhone: string, extra: Body = {}): Body {
    return { buyerName: 'บี', buyerPhone, qty: 2, consent: true, turnstileToken: TOKEN, ...extra };
  }

  /** Each call has its own IP unless the case tests the IP limit (§6). */
  function post(eventId: string, body: Body, options: IPostOptions = {}): request.Test {
    const call = request(app.getHttpServer())
      .post(`/api/public/events/${eventId}/holds`)
      .set('X-Forwarded-For', options.ip ?? nextIp())
      .send(body);
    return options.key ? call.set('Idempotency-Key', options.key) : call;
  }

  function nextIp(): string {
    ipCounter += 1;
    return `10.141.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  }

  /** Each call has its own phone unless the case tests the phone limit (§6). */
  function nextPhone(): string {
    phoneCounter += 1;
    return `083${String(phoneCounter).padStart(7, '0')}`;
  }

  /** A published ticketed event ten days ahead at ฿300.00 for 80 seats, unless the seed says otherwise. */
  async function insertEvent(seed: IEventSeed = {}): Promise<string> {
    const startsAt = new Date(Date.now() + 10 * DAY_MS);
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, early_bird_price, early_bird_until,
                          capacity, max_per_order, max_per_phone)
       VALUES ($1, 'Vinyl Night', $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        seed.kind ?? 'ticketed',
        startsAt,
        seed.endsAt ?? new Date(startsAt.getTime() + 5 * HOUR_MS),
        seed.status ?? 'published',
        seed.ticketPrice === undefined ? '300.00' : seed.ticketPrice,
        seed.earlyBirdPrice ?? null,
        seed.earlyBirdUntil ?? null,
        seed.capacity === undefined ? 80 : seed.capacity,
        seed.maxPerOrder ?? 6,
        seed.maxPerPhone ?? 10,
      ],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  async function insertHolds(eventId: string, holds: IHoldSeed[]): Promise<string[]> {
    const ids: string[] = [];
    for (const hold of holds) {
      const rows: Array<{ id: string }> = await dataSource.query(
        `INSERT INTO ticket_hold
           (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, phone_purge_at)
         VALUES ($1, 'Seeded buyer', $2, now(), $3::int, 300.00, $3::int * 300.00, 'x', now() + make_interval(mins => $4), $5,
                 now() + interval '30 days')
         RETURNING id`,
        [eventId, hold.phone, hold.qty, hold.expiresInMinutes, hold.status],
      );
      const id = rows[0]?.id;
      assert(id, 'hold inserted');
      ids.push(id);
    }
    return ids;
  }

  /** Issued tickets, as BRIEF-140 §6: one paid hold under the filler phone and `count` ticket rows. */
  async function insertIssuedTickets(eventId: string, count: number): Promise<void> {
    const [paidId] = await insertHolds(eventId, [{ phone: FILLER_PHONE, qty: count, status: 'paid', expiresInMinutes: 10 }]);
    assert(paidId, 'paid hold inserted');
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code)
       SELECT $1, $2, md5(i::text) || md5((i + 1000)::text), 'T' || lpad(i::text, 5, '0')
         FROM generate_series(1, $3::int) AS i`,
      [eventId, paidId, count],
    );
  }

  async function holdCount(eventId: string): Promise<number> {
    const rows: Array<{ count: number }> = await dataSource.query(
      `SELECT count(*)::int AS count FROM ticket_hold WHERE event_id = $1`,
      [eventId],
    );
    return countOf(rows);
  }

  async function allHoldCount(): Promise<number> {
    const rows: Array<{ count: number }> = await dataSource.query(`SELECT count(*)::int AS count FROM ticket_hold`);
    return countOf(rows);
  }

  function countOf(rows: Array<{ count: number }>): number {
    const row = rows[0];
    assert(row, 'count(*) returns one row');
    return row.count;
  }
});
