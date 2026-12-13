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
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff } from './staff-session.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

type Body = Record<string, unknown>;

class PassingTurnstileVerifier implements ITurnstileVerifier {
  public async verify(): Promise<boolean> {
    return true;
  }
}

interface IConcurrentEvent {
  capacity: number;
  maxPerPhone: number;
}

/** I-2: parallel holds never take more seats than the event has (BRIEF-141 AC 9, §6 — default pg pool of 10). */
describe('Ticket holds under concurrency (e2e, BRIEF-141 AC 9)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ITurnstileVerifier)
      .useValue(new PassingTurnstileVerifier())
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
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
  });

  it('AC 9: 8 guests asking for the last 5 seats at once → exactly 5 holds, 3 SOLD_OUT', async () => {
    const eventId = await insertEvent({ capacity: 5, maxPerPhone: 10 });

    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, index) => post(eventId, holdBody(`081000000${index + 1}`, 1), `198.51.100.${index + 1}`)),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([201, 201, 201, 201, 201, 409, 409, 409]);
    const refused = responses.filter((response) => response.status === 409);
    expect(refused.map((response) => response.body.code)).toEqual(['SOLD_OUT', 'SOLD_OUT', 'SOLD_OUT']);
    expect(await heldSeats(eventId)).toBe(5);
  });

  it('AC 9: one phone racing itself cannot pass max per phone', async () => {
    const eventId = await insertEvent({ capacity: 20, maxPerPhone: 10 });

    const responses = await Promise.all(
      Array.from({ length: 3 }, (_, index) => post(eventId, holdBody('0811111111', 4), `198.51.100.${index + 21}`)),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([201, 201, 409]);
    const refused = responses.find((response) => response.status === 409);
    assert(refused, 'one hold is refused');
    expect(refused.body.code).toBe('HOLD_LIMIT');
    expect(refused.body.data).toEqual({ reason: 'per_phone', remaining: 2 });
    expect(await heldSeats(eventId)).toBe(8);
  });

  function holdBody(buyerPhone: string, qty: number): Body {
    return { buyerName: 'บี', buyerPhone, qty, consent: true, turnstileToken: TOKEN };
  }

  async function post(eventId: string, body: Body, ip: string): Promise<request.Response> {
    return await request(app.getHttpServer())
      .post(`/api/public/events/${eventId}/holds`)
      .set('X-Forwarded-For', ip)
      .send(body);
  }

  async function insertEvent(seed: IConcurrentEvent): Promise<string> {
    const startsAt = new Date(Date.now() + 10 * DAY_MS);
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, capacity, max_per_order, max_per_phone)
       VALUES ('ticketed', 'Last seats', $1, $2, 'published', 300.00, $3, 6, $4) RETURNING id`,
      [startsAt, new Date(startsAt.getTime() + 5 * HOUR_MS), seed.capacity, seed.maxPerPhone],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  async function heldSeats(eventId: string): Promise<number> {
    const rows: Array<{ seats: number }> = await dataSource.query(
      `SELECT COALESCE(sum(qty), 0)::int AS seats FROM ticket_hold
        WHERE event_id = $1 AND status = 'held' AND expires_at > now()`,
      [eventId],
    );
    const row = rows[0];
    assert(row, 'sum returns one row');
    return row.seats;
  }
});
