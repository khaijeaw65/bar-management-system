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

describe('E-ticket page (e2e, BRIEF-142 AC 12-13)', () => {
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

  it('AC 12: the e-ticket token opens the whole purchase without the phone, and shows a check-in', async () => {
    const startsAt = new Date(Date.now() + 10 * DAY_MS);
    const endsAt = new Date(startsAt.getTime() + 5 * HOUR_MS);
    const eventId = await insertEvent(startsAt, endsAt);
    const holdId = await insertHold(eventId);
    slips.next = { kind: 'verified', transRef: 'RT-1', amount: '600.00', receiverMatch: 'matched' };
    const purchase = await request(app.getHttpServer())
      .post(`/api/public/holds/${holdId}/slip`)
      .set('X-Forwarded-For', nextIp())
      .send({ payload: 'slip-qr' })
      .expect(200);
    const token = purchase.body.data.eTicketToken as string;
    const codes = (purchase.body.data.tickets as Array<{ shortCode: string }>).map((ticket) => ticket.shortCode);
    expect([...codes].sort()).toEqual(codes);

    const page = await getETicket(token).expect(200);

    expect(Object.keys(page.body.data).sort()).toEqual(['buyerName', 'event', 'tickets']);
    expect(page.body.data).toEqual({
      event: { id: eventId, title: 'Vinyl Night', startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), posterUrl: null },
      buyerName: 'บี',
      tickets: [
        { shortCode: codes[0], checkedInAt: null },
        { shortCode: codes[1], checkedInAt: null },
      ],
    });
    expect(JSON.stringify(page.body)).not.toContain('0899999999');
    expect(page.headers['cache-control']).toBe('no-store');

    await dataSource.query(`UPDATE ticket SET checked_in_at = now() WHERE hold_id = $1 AND short_code = $2`, [holdId, codes[1]]);
    const after = await getETicket(token).expect(200);
    const tickets = after.body.data.tickets as Array<{ shortCode: string; checkedInAt: string | null }>;
    expect(tickets[0]).toEqual({ shortCode: codes[0], checkedInAt: null });
    expect(tickets[1]?.shortCode).toBe(codes[1]);
    const checkedInAt = tickets[1]?.checkedInAt;
    assert(checkedInAt, 'the second ticket is checked in');
    expect(Date.parse(checkedInAt)).not.toBeNaN();
  });

  it('AC 13: a malformed token and a well-formed token never issued are both 404 NOT_FOUND', async () => {
    const malformed = await getETicket('x').expect(404);
    expect(malformed.body.code).toBe('NOT_FOUND');
    const unknown = await getETicket('A'.repeat(43)).expect(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
  });

  function getETicket(token: string): request.Test {
    return request(app.getHttpServer()).get(`/api/public/tickets/${token}`).set('X-Forwarded-For', nextIp());
  }

  function nextIp(): string {
    ipCounter += 1;
    return `10.144.0.${ipCounter}`;
  }

  async function insertEvent(startsAt: Date, endsAt: Date): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status, ticket_price, capacity, max_per_order, max_per_phone)
       VALUES ('ticketed', 'Vinyl Night', $1, $2, 'published', 300.00, 80, 6, 10) RETURNING id`,
      [startsAt, endsAt],
    );
    const id = rows[0]?.id;
    assert(id, 'event inserted');
    return id;
  }

  /** A `held` hold for 2 at ฿600.00 with every NOT NULL column (§6). */
  async function insertHold(eventId: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, phone_purge_at)
       VALUES ($1, 'บี', '0899999999', now(), 2, 300.00, 600.00, 'x', now() + interval '10 minutes', 'held',
               now() + interval '30 days')
       RETURNING id`,
      [eventId],
    );
    const id = rows[0]?.id;
    assert(id, 'hold inserted');
    return id;
  }
});
