import './set-auth-env.js';
import { Injectable, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { SlipVerifier, type SlipVerifyResult } from '../src/modules/payment/domain/ports/slip-verifier.port.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff } from './staff-session.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const FILLER_PHONE = '0899999999';

/** File-local copy of `reservation-payments.e2e-spec.ts:36-47`: a result per call, then `next`; counts calls. */
@Injectable()
class ScriptedSlipVerifier implements SlipVerifier {
  public next: SlipVerifyResult = { kind: 'unavailable' };
  public queue: SlipVerifyResult[] = [];
  public calls = 0;

  public async verify(): Promise<SlipVerifyResult> {
    this.calls += 1;
    const queued = this.queue.shift();
    if (queued) return queued;
    return this.next;
  }
}

function verified(amount: string, transRef: string): SlipVerifyResult {
  return { kind: 'verified', transRef, amount, receiverMatch: 'matched' };
}

/** I-2 and the spend-once rule when two slips land at the same moment (BRIEF-142 AC 10-11). */
describe('Ticket slips under concurrency (e2e, BRIEF-142 AC 10-11)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ipCounter = 0;
  const slips = new ScriptedSlipVerifier();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SlipVerifier)
      .useValue(slips)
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
    slips.next = { kind: 'unavailable' };
    slips.queue = [];
    slips.calls = 0;
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    await insertStaff(dataSource, 'Owner', 'เจ้าของ');
    await seedVenue(dataSource);
    await dataSource.query(`UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`);
  });

  it('AC 10: two different slips for one unexpired hold — one pays, the other is 409 INVALID_STATE_TRANSITION', async () => {
    const holdId = await insertHold(await insertEvent(), 10);
    slips.queue = [verified('600.00', 'RT-A'), verified('600.00', 'RT-B')];

    const responses = await Promise.all([postSlip(holdId), postSlip(holdId)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(responses.find((response) => response.status === 409)?.body.code).toBe('INVALID_STATE_TRANSITION');
    expect(await count(`SELECT count(*)::int AS count FROM ticket WHERE hold_id = $1`, [holdId])).toBe(2);
    expect(await count(`SELECT count(*)::int AS count FROM used_slip WHERE owner_id = $1`, [holdId])).toBe(1);
    expect(
      await count(
        `SELECT count(*)::int AS count FROM audit_log WHERE entity = 'ticket_hold' AND entity_id = $1 AND action = 'REJECT'`,
        [holdId],
      ),
    ).toBe(1);
  });

  it('AC 11: two late slips for the last 2 seats — one issues, the other is 409 HOLD_EXPIRED_SOLD_OUT (I-2)', async () => {
    const eventId = await insertEvent();
    await insertIssuedTickets(eventId, 78);
    const first = await insertHold(eventId, -5, '0811111111');
    const second = await insertHold(eventId, -5, '0822222222');
    slips.queue = [verified('600.00', 'RT-1'), verified('600.00', 'RT-2')];

    const responses = await Promise.all([postSlip(first), postSlip(second)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(responses.find((response) => response.status === 409)?.body.code).toBe('HOLD_EXPIRED_SOLD_OUT');
    expect(await count(`SELECT count(*)::int AS count FROM ticket WHERE event_id = $1`, [eventId])).toBe(80);
    const statuses: Array<{ status: string }> = await dataSource.query(
      `SELECT status FROM ticket_hold WHERE id = ANY($1::uuid[]) ORDER BY status`,
      [[first, second]],
    );
    expect(statuses.map((row) => row.status)).toEqual(['paid', 'rejected']);
  });

  function postSlip(holdId: string): request.Test {
    ipCounter += 1;
    return request(app.getHttpServer())
      .post(`/api/public/holds/${holdId}/slip`)
      .set('X-Forwarded-For', `10.143.0.${ipCounter}`)
      .send({ payload: 'slip-qr' });
  }

  async function insertEvent(): Promise<string> {
    const startsAt = new Date(Date.now() + 10 * DAY_MS);
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, capacity, max_per_order, max_per_phone)
       VALUES ('ticketed', 'Vinyl Night', $1, $2, 'published', 300.00, 80, 6, 10) RETURNING id`,
      [startsAt, new Date(startsAt.getTime() + 5 * HOUR_MS)],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  /** A `held` hold for 2 at ฿600.00 with every NOT NULL column (§6). */
  async function insertHold(eventId: string, expiresInMinutes: number, phone = FILLER_PHONE): Promise<string> {
    return await insertHoldRow(eventId, { qty: 2, status: 'held', expiresInMinutes, phone });
  }

  /** Issued tickets, as BRIEF-140 §6: one paid hold under the filler phone and `count` ticket rows. */
  async function insertIssuedTickets(eventId: string, ticketCount: number): Promise<void> {
    const paidId = await insertHoldRow(eventId, { qty: ticketCount, status: 'paid', expiresInMinutes: 10, phone: FILLER_PHONE });
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code)
       SELECT $1, $2, md5(i::text) || md5((i + 1000)::text), 'T' || lpad(i::text, 5, '0')
         FROM generate_series(1, $3::int) AS i`,
      [eventId, paidId, ticketCount],
    );
  }

  async function insertHoldRow(
    eventId: string,
    seed: { qty: number; status: 'held' | 'paid'; expiresInMinutes: number; phone: string },
  ): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, phone_purge_at)
       VALUES ($1, 'บี', $2, now(), $3::int, 300.00, $3::int * 300.00, 'x', now() + make_interval(mins => $4), $5,
               now() + interval '30 days')
       RETURNING id`,
      [eventId, seed.phone, seed.qty, seed.expiresInMinutes, seed.status],
    );
    const id = rows[0]?.id;
    assert(id, 'hold inserted');
    return id;
  }

  async function count(sql: string, params: unknown[]): Promise<number> {
    const rows: Array<{ count: number }> = await dataSource.query(sql, params);
    const row = rows[0];
    assert(row, 'count(*) returns one row');
    return row.count;
  }
});
