import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const HOUR_MS = 60 * 60 * 1000;
/** R1 symbols: letters without I / O, digits 2–9. */
const CODE_SYMBOLS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface HoldFixture {
  buyerName: string;
  buyerPhone: string | null;
  codes: string[];
}

describe('Ticket door summary and wrong-event data (e2e, BRIEF-151 AC 1-3, 5)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let nanToken: string;
  let oatToken: string;
  let eventE: string;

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
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    await insertStaff(dataSource, 'Owner');
    const nanId = await insertStaff(dataSource, 'แนน', 'พนักงาน');
    const oatId = await insertStaff(dataSource, 'โอ๊ต', null);
    nanToken = (await staffSession(app, nanId)).accessToken;
    oatToken = (await staffSession(app, oatId)).accessToken;
    eventE = await insertEvent('Vinyl Night', 4);
  });

  it('AC 1: a live event with 80 tickets, 73 checked in, answers { sold: 80, checkedIn: 73 }', async () => {
    const codes = Array.from({ length: 80 }, (_, index) => `A2B3${CODE_SYMBOLS[Math.floor(index / 32)]}${CODE_SYMBOLS[index % 32]}`);
    await insertHoldWithTickets(eventE, { buyerName: 'คุณบี', buyerPhone: '0810004421', codes });
    await dataSource.query(
      `UPDATE ticket SET checked_in_at = now()
        WHERE id IN (SELECT id FROM ticket WHERE event_id = $1 ORDER BY short_code LIMIT 73)`,
      [eventE],
    );

    const response = await summary(nanToken, eventE).expect(200);

    expect(response.body.data).toEqual({ sold: 80, checkedIn: 73 });
  });

  it('AC 2: no tickets → zeros; ended 13 h ago or unknown → 404 NOT_FOUND; a malformed id → 400', async () => {
    const eventE2 = await insertEvent('Empty Night', 4);
    const eventE5 = await insertEvent('E5', -13);

    const empty = await summary(nanToken, eventE2).expect(200);
    expect(empty.body.data).toEqual({ sold: 0, checkedIn: 0 });

    const ended = await summary(nanToken, eventE5).expect(404);
    expect(ended.body.code).toBe('NOT_FOUND');
    expect(ended.body.message).toBe('ไม่พบอีเวนต์');
    const unknown = await summary(nanToken, '99999999-9999-4999-8999-999999999999').expect(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
    expect(unknown.body.message).toBe('ไม่พบอีเวนต์');
    const malformed = await summary(nanToken, 'abc').expect(400);
    expect(malformed.body.code).toBe('VALIDATION_ERROR');
  });

  it('AC 3: a session without ticket:check_in gets 403 FORBIDDEN', async () => {
    const denied = await summary(oatToken, eventE).expect(403);

    expect(denied.body.code).toBe('FORBIDDEN');
  });

  it('AC 5: a code in two other events names the one that starts later', async () => {
    // G first: a lookup without the starts_at order would find G's ticket first and fail.
    const eventG = await insertPastEvent('Old Night', 30);
    await insertHoldWithTickets(eventG, { buyerName: 'จี', buyerPhone: '0810006666', codes: ['Q6R7S8'] });
    const eventF = await insertEvent('Jazz Night', 4);
    await insertHoldWithTickets(eventF, { buyerName: 'เอฟ', buyerPhone: '0810005555', codes: ['Q6R7S8'] });

    const response = await request(app.getHttpServer())
      .post('/api/tickets/check-in')
      .set({ Authorization: `Bearer ${nanToken}` })
      .send({ eventId: eventE, code: 'Q6R7S8' })
      .expect(409);

    expect(response.body.code).toBe('TICKET_WRONG_EVENT');
    expect(response.body.message).toBe('ตั๋วของงานอื่น');
    expect(response.body.data).toEqual({ eventTitle: 'Jazz Night', startsAt: await startsAtIso(eventF) });
    const changed: Array<{ count: number }> = await dataSource.query(
      `SELECT count(*)::int AS count FROM ticket WHERE short_code = 'Q6R7S8' AND checked_in_at IS NOT NULL`,
    );
    expect(changed[0]?.count).toBe(0);
  });

  function summary(token: string, eventId: string): request.Test {
    return request(app.getHttpServer())
      .get('/api/tickets/door-summary')
      .query({ eventId })
      .set({ Authorization: `Bearer ${token}` });
  }

  /** As `ticket-door.e2e-spec.ts`: a published ticketed event that started 1 h ago (5 h before its end when ended). */
  async function insertEvent(title: string, endsInHours: number): Promise<string> {
    const endsAt = new Date(Date.now() + endsInHours * HOUR_MS);
    const startsAt = new Date(Math.min(Date.now() - HOUR_MS, endsAt.getTime() - 5 * HOUR_MS));
    return await insertEventAt(title, startsAt, endsAt);
  }

  /** §6 AC 5 G: started `daysAgo` days ago, ran 5 h. */
  async function insertPastEvent(title: string, daysAgo: number): Promise<string> {
    const startsAt = new Date(Date.now() - daysAgo * 24 * HOUR_MS);
    return await insertEventAt(title, startsAt, new Date(startsAt.getTime() + 5 * HOUR_MS));
  }

  async function insertEventAt(title: string, startsAt: Date, endsAt: Date): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, capacity)
       VALUES ('ticketed', $1, $2, $3, 'published', 300.00, 80) RETURNING id`,
      [title, startsAt, endsAt],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  /** As `ticket-door.e2e-spec.ts`: a paid hold with qty = its number of tickets, every NOT NULL column set. */
  async function insertHoldWithTickets(eventId: string, hold: HoldFixture): Promise<void> {
    const qty = hold.codes.length;
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status,
          paid_at, phone_purge_at)
       VALUES ($1, $2, $3, now(), $4::int, 300.00, $4::int * 300.00, 'x', now() + interval '15 minutes', 'paid', now(),
               now() + interval '30 days')
       RETURNING id`,
      [eventId, hold.buyerName, hold.buyerPhone, qty],
    );
    const holdId = rows[0]?.id;
    assert(holdId, 'hold inserted');
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code)
       SELECT $1::uuid, $2, md5($1::uuid::text || c) || md5(c || 'x'), c FROM unnest($3::text[]) AS c`,
      [eventId, holdId, hold.codes],
    );
  }

  async function startsAtIso(eventId: string): Promise<string> {
    const rows: Array<{ starts_at: Date }> = await dataSource.query(`SELECT starts_at FROM event WHERE id = $1`, [eventId]);
    const row = rows[0];
    assert(row, 'event exists');
    return row.starts_at.toISOString();
  }
});
