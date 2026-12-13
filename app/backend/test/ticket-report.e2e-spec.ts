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
const DAY_MS = 24 * HOUR_MS;
const EARLY_BIRD_HOLDS = 15;
const REGULAR_HOLDS = 17;
const PAID_LATE_INDEXES = new Set([3, 20]);
const PURGED_INDEX = 0;

interface PaidHold {
  id: string;
  buyerName: string;
  buyerPhone: string | null;
  qty: number;
}

interface BuyerRow {
  buyerName: string;
  phoneLast4: string | null;
  qty: number;
  paidAt: string;
  earlyBird: boolean;
  checkedIn: number;
}

describe('Ticket report (e2e, BRIEF-143 AC 8-10)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let nanId: string;
  let ownerToken: string;
  let staffToken: string;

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
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'Owner'))).accessToken;
    nanId = await insertStaff(dataSource, 'แนน', 'พนักงาน');
    staffToken = (await staffSession(app, nanId)).accessToken;
  });

  it('AC 8: the owner sees sold vs checked in, ticket income, buyers (phone last 4) and the hold summary', async () => {
    const eventE2 = await insertTicketedEvent(80, new Date(Date.now() - 3 * DAY_MS));
    const paidHolds = await insertE2Holds(eventE2);
    await insertE2Tickets(eventE2, paidHolds);

    const response = await report(ownerToken, eventE2).expect(200);

    const data = response.body.data as Record<string, unknown>;
    expect(data).toMatchObject({
      eventId: eventE2,
      capacity: 80,
      sold: 80,
      checkedIn: 73,
      notArrived: 7,
      revenue: '22500.00',
      revenueByPrice: [
        { unitPrice: '250.00', qty: 30 },
        { unitPrice: '300.00', qty: 50 },
      ],
      holds: { total: 43, paid: 32, paidSeats: 80, paidLate: 2, expiredUnpaid: 10, rejectedLate: 1 },
    });
    const buyers = data.buyers as BuyerRow[];
    expect(buyers).toHaveLength(32);
    const paidAts = buyers.map((buyer) => buyer.paidAt);
    expect([...paidAts].sort().reverse()).toEqual(paidAts);
    for (const buyer of buyers) {
      expect(Object.keys(buyer).sort()).toEqual(['buyerName', 'checkedIn', 'earlyBird', 'paidAt', 'phoneLast4', 'qty']);
    }

    const latest = paidHolds[EARLY_BIRD_HOLDS + REGULAR_HOLDS - 1];
    assert(latest, 'the latest paid hold exists');
    expect(buyers[0]).toEqual({
      buyerName: latest.buyerName,
      phoneLast4: latest.buyerPhone?.slice(-4),
      qty: 2,
      paidAt: await paidAtOf(latest.id),
      earlyBird: false,
      checkedIn: 0,
    });
    const purged = paidHolds[PURGED_INDEX];
    assert(purged, 'the purged hold exists');
    expect(buyers[31]).toEqual({
      buyerName: purged.buyerName,
      phoneLast4: null,
      qty: 2,
      paidAt: await paidAtOf(purged.id),
      earlyBird: true,
      checkedIn: 2,
    });

    // The event uuid is left out: its hex could hold 5 digits by chance.
    const fields = JSON.stringify({ ...data, eventId: null });
    for (const hold of paidHolds) {
      if (hold.buyerPhone) expect(fields).not.toContain(hold.buyerPhone.slice(-5));
    }
  });

  it('AC 9: a ticketed event with no sales answers zeros; an open event, an unknown id and a bad id are 404', async () => {
    const eventE3 = await insertTicketedEvent(50, null);

    const empty = await report(ownerToken, eventE3).expect(200);

    expect(empty.body.data).toEqual({
      eventId: eventE3,
      capacity: 50,
      sold: 0,
      checkedIn: 0,
      notArrived: 0,
      revenue: '0.00',
      revenueByPrice: [],
      buyers: [],
      holds: { total: 0, paid: 0, paidSeats: 0, paidLate: 0, expiredUnpaid: 0, rejectedLate: 0 },
    });
    const openEvent = await insertOpenEvent();
    const open = await report(ownerToken, openEvent).expect(404);
    expect(open.body.code).toBe('NOT_FOUND');
    const unknown = await report(ownerToken, '99999999-9999-4999-8999-999999999999').expect(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
    const malformed = await report(ownerToken, 'abc').expect(404);
    expect(malformed.body.code).toBe('NOT_FOUND');
  });

  it('AC 10: a Staff session gets 403 FORBIDDEN on the report', async () => {
    const eventE2 = await insertTicketedEvent(80, null);

    const denied = await report(staffToken, eventE2).expect(403);

    expect(denied.body.code).toBe('FORBIDDEN');
  });

  function report(token: string, eventId: string): request.Test {
    return request(app.getHttpServer())
      .get(`/api/events/${eventId}/tickets/report`)
      .set({ Authorization: `Bearer ${token}` });
  }

  async function insertTicketedEvent(capacity: number, earlyBirdUntil: Date | null): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, early_bird_price, early_bird_until, capacity)
       VALUES ('ticketed', 'Vinyl Night', $1, $2, 'published', 300.00, 250.00, $3, $4) RETURNING id`,
      [new Date(Date.now() - HOUR_MS), new Date(Date.now() + 4 * HOUR_MS), earlyBirdUntil, capacity],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  async function insertOpenEvent(): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status)
       VALUES ('open', 'Football Night', $1, $2, 'published') RETURNING id`,
      [new Date(Date.now() - HOUR_MS), new Date(Date.now() + 4 * HOUR_MS)],
    );
    const id = rows[0]?.id;
    assert(id, 'open event inserted');
    return id;
  }

  /**
   * §6 AC 8 fixture: 15 early-bird paid holds × 2 at ฿250.00, 16 paid × 3 + 1 paid × 2 at ฿300.00 (the last one
   * paid latest), 2 of them paid late, the first one with its phone purged; 10 expired `held` holds; 1 `rejected`.
   */
  async function insertE2Holds(eventId: string): Promise<PaidHold[]> {
    const paidHolds: PaidHold[] = [];
    for (let index = 0; index < EARLY_BIRD_HOLDS + REGULAR_HOLDS; index += 1) {
      paidHolds.push(await insertPaidHold(eventId, index));
    }
    for (let index = 0; index < 10; index += 1) {
      await insertOtherHold(eventId, { name: `ค้างจ่าย${index + 1}`, qty: 1, status: 'held' });
    }
    await insertOtherHold(eventId, { name: 'สลิปช้า', qty: 2, status: 'rejected' });
    return paidHolds;
  }

  async function insertPaidHold(eventId: string, index: number): Promise<PaidHold> {
    const isEarlyBird = index < EARLY_BIRD_HOLDS;
    const isLast = index === EARLY_BIRD_HOLDS + REGULAR_HOLDS - 1;
    const qty = isEarlyBird || isLast ? 2 : 3;
    const unitPrice = isEarlyBird ? '250.00' : '300.00';
    const consentAt = new Date(Date.now() - (isEarlyBird ? 5 : 1) * DAY_MS);
    const paidAt = new Date(consentAt.getTime() + index * 1000);
    const expiresAt = new Date(paidAt.getTime() + (PAID_LATE_INDEXES.has(index) ? -60_000 : 5 * 60_000));
    const buyerName = `ผู้ซื้อ${String(index + 1).padStart(2, '0')}`;
    const buyerPhone = index === PURGED_INDEX ? null : `08100001${String(index).padStart(2, '0')}`;
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status,
          paid_at, phone_purge_at)
       VALUES ($1, $2, $3, $4, $5::int, $6::numeric, $5::int * $6::numeric, 'x', $7, 'paid', $8, now() + interval '30 days')
       RETURNING id`,
      [eventId, buyerName, buyerPhone, consentAt, qty, unitPrice, expiresAt, paidAt],
    );
    const id = rows[0]?.id;
    assert(id, 'paid hold inserted');
    return { id, buyerName, buyerPhone, qty };
  }

  async function insertOtherHold(
    eventId: string,
    hold: { name: string; qty: number; status: 'held' | 'rejected' },
  ): Promise<void> {
    await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status,
          phone_purge_at)
       VALUES ($1, $2, '0810009999', now() - interval '2 hours', $3::int, 300.00, $3::int * 300.00, 'x',
               now() - interval '1 hour', $4, now() + interval '30 days')`,
      [eventId, hold.name, hold.qty, hold.status],
    );
  }

  /** 80 tickets T00001…T00080 over the paid holds in order; the first 73 by code checked in by แนน. */
  async function insertE2Tickets(eventId: string, paidHolds: PaidHold[]): Promise<void> {
    const holdIds = paidHolds.flatMap((hold) => Array.from({ length: hold.qty }, () => hold.id));
    expect(holdIds).toHaveLength(80);
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code, checked_in_at, checked_in_by)
       SELECT $1::uuid, h.hold_id, md5($1::uuid::text || h.i::text) || md5(h.i::text || 'x'), 'T' || lpad(h.i::text, 5, '0'),
              CASE WHEN h.i <= 73 THEN now() END, CASE WHEN h.i <= 73 THEN $3::uuid END
         FROM unnest($2::uuid[]) WITH ORDINALITY AS h(hold_id, i)`,
      [eventId, holdIds, nanId],
    );
  }

  async function paidAtOf(holdId: string): Promise<string> {
    const rows: Array<{ paid_at: Date }> = await dataSource.query(`SELECT paid_at FROM ticket_hold WHERE id = $1`, [holdId]);
    const paidAt = rows[0]?.paid_at;
    assert(paidAt, 'the hold has a paid time');
    return paidAt.toISOString();
  }
});
