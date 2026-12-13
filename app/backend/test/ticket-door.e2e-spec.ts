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

interface HoldFixture {
  buyerName: string;
  buyerPhone: string | null;
  codes: string[];
}

interface CheckedInRow {
  checked_in_at: Date | null;
  checked_in_by: string | null;
}

describe('Ticket door check-in and search (e2e, BRIEF-143 AC 1-7, 10)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let nanId: string;
  let fonId: string;
  let nanToken: string;
  let fonToken: string;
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
    nanId = await insertStaff(dataSource, 'แนน', 'พนักงาน');
    fonId = await insertStaff(dataSource, 'ฝน', 'พนักงาน');
    const oatId = await insertStaff(dataSource, 'โอ๊ต', null);
    nanToken = (await staffSession(app, nanId)).accessToken;
    fonToken = (await staffSession(app, fonId)).accessToken;
    oatToken = (await staffSession(app, oatId)).accessToken;
    eventE = await insertEvent('Vinyl Night', 4);
    await insertHoldWithTickets(eventE, { buyerName: 'คุณบี', buyerPhone: '0810004421', codes: ['A2B3C4', 'K7Q2MD'] });
    await insertHoldWithTickets(eventE, { buyerName: 'บีม', buyerPhone: '0810000917', codes: ['M3N4P5'] });
    await insertHoldWithTickets(eventE, { buyerName: 'จอย', buyerPhone: '0810003380', codes: ['J8K9L2'] });
    await insertHoldWithTickets(eventE, { buyerName: 'ต่อ', buyerPhone: null, codes: ['T4U5V6'] });
  });

  it('AC 1: an unused ticket checks in, the code is upper-cased, and the answer lists the purchase', async () => {
    const response = await checkIn(nanToken, { eventId: eventE, code: 'k7q2md' }).expect(200);

    expect(response.body.data).toEqual({
      shortCode: 'K7Q2MD',
      buyerName: 'คุณบี',
      position: 2,
      holdQty: 2,
      checkedInAt: expect.any(String),
      otherUnused: ['A2B3C4'],
    });
    const row = await ticketRow(eventE, 'K7Q2MD');
    assert(row.checked_in_at, 'the ticket is checked in');
    expect(row.checked_in_at.toISOString()).toBe(response.body.data.checkedInAt);
    expect(row.checked_in_by).toBe(nanId);
  });

  it('AC 2: the same code again is 409 TICKET_USED with the first time and staff name; the row is unchanged', async () => {
    const first = await checkIn(nanToken, { eventId: eventE, code: 'k7q2md' }).expect(200);
    const firstAt = first.body.data.checkedInAt as string;

    const again = await checkIn(nanToken, { eventId: eventE, code: 'k7q2md' }).expect(409);

    expect(again.body.code).toBe('TICKET_USED');
    expect(again.body.message).toBe('ตั๋วนี้เข้างานไปแล้ว');
    expect(again.body.data).toEqual({ checkedInAt: firstAt, checkedInByName: 'แนน' });
    const row = await ticketRow(eventE, 'K7Q2MD');
    expect(row.checked_in_at?.toISOString()).toBe(firstAt);
    expect(row.checked_in_by).toBe(nanId);
  });

  it('AC 3: two devices scan the same unused ticket at once — exactly one gets in (I-1)', async () => {
    const [byNan, byFon] = await Promise.all([
      checkIn(nanToken, { eventId: eventE, code: 'M3N4P5' }),
      checkIn(fonToken, { eventId: eventE, code: 'M3N4P5' }),
    ]);

    expect([byNan.status, byFon.status].sort()).toEqual([200, 409]);
    const loser = byNan.status === 409 ? byNan : byFon;
    expect(loser.body.code).toBe('TICKET_USED');
    const winnerId = byNan.status === 200 ? nanId : fonId;
    const row = await ticketRow(eventE, 'M3N4P5');
    expect(row.checked_in_by).toBe(winnerId);
  });

  it('AC 4: a code that exists only in another event is 409 TICKET_WRONG_EVENT', async () => {
    const eventF = await insertEvent('Jazz Night', 4);
    await insertHoldWithTickets(eventF, { buyerName: 'เอฟ', buyerPhone: '0810005555', codes: ['Q6R7S8'] });

    const response = await checkIn(nanToken, { eventId: eventE, code: 'Q6R7S8' }).expect(409);

    expect(response.body.code).toBe('TICKET_WRONG_EVENT');
    expect(response.body.message).toBe('ตั๋วของงานอื่น');
    // BRIEF-151 P-4 (DR-068): the error names the other event.
    const eventRows: Array<{ starts_at: Date }> = await dataSource.query(`SELECT starts_at FROM event WHERE id = $1`, [eventF]);
    assert(eventRows[0], 'event F exists');
    expect(response.body.data).toEqual({ eventTitle: 'Jazz Night', startsAt: eventRows[0].starts_at.toISOString() });
    const row = await ticketRow(eventF, 'Q6R7S8');
    expect(row.checked_in_at).toBeNull();
  });

  it('AC 5: an unknown code is 404 TICKET_NOT_FOUND; malformed codes are 400 VALIDATION_ERROR', async () => {
    const unknown = await checkIn(nanToken, { eventId: eventE, code: 'Z9Z9Z9' }).expect(404);
    expect(unknown.body.code).toBe('TICKET_NOT_FOUND');
    expect(unknown.body.message).toBe('ไม่พบรหัสนี้');

    const tooShort = await checkIn(nanToken, { eventId: eventE, code: 'K7Q2M' }).expect(400);
    expect(tooShort.body.code).toBe('VALIDATION_ERROR');
    const badSymbol = await checkIn(nanToken, { eventId: eventE, code: 'K7Q2M0' }).expect(400);
    expect(badSymbol.body.code).toBe('VALIDATION_ERROR');
  });

  describe('AC 6: search by name or phone', () => {
    it('matches a name anywhere, case-insensitive, ordered by name then code', async () => {
      const response = await search(nanToken, { eventId: eventE, q: 'บี' }).expect(200);

      expect(response.body.data).toEqual([
        { shortCode: 'A2B3C4', buyerName: 'คุณบี', phoneLast4: '4421', checkedInAt: null },
        { shortCode: 'K7Q2MD', buyerName: 'คุณบี', phoneLast4: '4421', checkedInAt: null },
        { shortCode: 'M3N4P5', buyerName: 'บีม', phoneLast4: '0917', checkedInAt: null },
      ]);
    });

    it('matches the last digits of the phone', async () => {
      const response = await search(nanToken, { eventId: eventE, q: '4421' }).expect(200);

      expect(response.body.data).toEqual([
        { shortCode: 'A2B3C4', buyerName: 'คุณบี', phoneLast4: '4421', checkedInAt: null },
        { shortCode: 'K7Q2MD', buyerName: 'คุณบี', phoneLast4: '4421', checkedInAt: null },
      ]);
    });

    it('shows a checked-in ticket with its time', async () => {
      const done = await checkIn(nanToken, { eventId: eventE, code: 'M3N4P5' }).expect(200);

      const response = await search(nanToken, { eventId: eventE, q: 'บีม' }).expect(200);

      expect(response.body.data).toEqual([
        { shortCode: 'M3N4P5', buyerName: 'บีม', phoneLast4: '0917', checkedInAt: done.body.data.checkedInAt },
      ]);
    });

    it('refuses q under 2 characters without echoing it, and takes wildcards and backslash literally', async () => {
      const short = await search(nanToken, { eventId: eventE, q: 'x' }).expect(400);
      expect(short.body.code).toBe('VALIDATION_ERROR');

      const literal = await search(nanToken, { eventId: eventE, q: 'a%_\\' }).expect(200);
      expect(literal.body.data).toEqual([]);
      const percent = await search(nanToken, { eventId: eventE, q: '%%' }).expect(200);
      expect(percent.body.data).toEqual([]);
    });

    it('answers at most 50 rows', async () => {
      const eventE4 = await insertEvent('Big Night', 4);
      const codes = Array.from({ length: 51 }, (_, index) => `B${String(index + 1).padStart(5, '0')}`);
      await insertHoldWithTickets(eventE4, { buyerName: 'บีบี', buyerPhone: '0810007777', codes });

      const response = await search(nanToken, { eventId: eventE4, q: 'บีบี' }).expect(200);

      expect(response.body.data).toHaveLength(50);
    });
  });

  describe('AC 7: purged phones and ended events', () => {
    it('a hold whose phone was purged answers phoneLast4 null', async () => {
      const response = await search(nanToken, { eventId: eventE, q: 'ต่อ' }).expect(200);

      expect(response.body.data).toEqual([
        { shortCode: 'T4U5V6', buyerName: 'ต่อ', phoneLast4: null, checkedInAt: null },
      ]);
    });

    it('an event that ended more than 12 h ago, or an unknown event, is 404 NOT_FOUND', async () => {
      const eventE5 = await insertEvent('Old Night', -13);
      await insertHoldWithTickets(eventE5, { buyerName: 'บีเก่า', buyerPhone: '0810008888', codes: ['W2X3Y4'] });
      // Control: the same search on a live event answers, so the 404 below comes from the event's age.
      await search(nanToken, { eventId: eventE, q: 'บี' }).expect(200);

      const ended = await search(nanToken, { eventId: eventE5, q: 'บี' }).expect(404);
      expect(ended.body.code).toBe('NOT_FOUND');
      const unknown = await search(nanToken, { eventId: '99999999-9999-4999-8999-999999999999', q: 'บี' }).expect(404);
      expect(unknown.body.code).toBe('NOT_FOUND');
    });
  });

  it('AC 10: a session without ticket:check_in gets 403 FORBIDDEN on check-in and search', async () => {
    const denied = await checkIn(oatToken, { eventId: eventE, code: 'K7Q2MD' }).expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
    const deniedSearch = await search(oatToken, { eventId: eventE, q: 'บี' }).expect(403);
    expect(deniedSearch.body.code).toBe('FORBIDDEN');
    const row = await ticketRow(eventE, 'K7Q2MD');
    expect(row.checked_in_at).toBeNull();
  });

  function checkIn(token: string, body: { eventId: string; code: string }): request.Test {
    return request(app.getHttpServer())
      .post('/api/tickets/check-in')
      .set({ Authorization: `Bearer ${token}` })
      .send(body);
  }

  function search(token: string, query: { eventId: string; q: string }): request.Test {
    return request(app.getHttpServer())
      .get('/api/tickets/search')
      .query(query)
      .set({ Authorization: `Bearer ${token}` });
  }

  /** A published ticketed event that started 1 h ago (5 h before `endsInHours` when it already ended). */
  async function insertEvent(title: string, endsInHours: number): Promise<string> {
    const endsAt = new Date(Date.now() + endsInHours * HOUR_MS);
    const startsAt = new Date(Math.min(Date.now() - HOUR_MS, endsAt.getTime() - 5 * HOUR_MS));
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, capacity)
       VALUES ('ticketed', $1, $2, $3, 'published', 300.00, 80) RETURNING id`,
      [title, startsAt, endsAt],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  /** A paid hold with qty = its number of tickets, every NOT NULL column set (§6). */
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

  async function ticketRow(eventId: string, code: string): Promise<CheckedInRow> {
    const rows: CheckedInRow[] = await dataSource.query(
      `SELECT checked_in_at, checked_in_by FROM ticket WHERE event_id = $1 AND short_code = $2`,
      [eventId, code],
    );
    const row = rows[0];
    assert(row, `ticket ${code} exists`);
    return row;
  }
});
