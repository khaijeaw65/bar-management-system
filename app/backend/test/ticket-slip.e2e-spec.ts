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
const SLIP = { payload: 'slip-qr' };
const SOLD_OUT_MESSAGE = 'ที่เต็มแล้ว — ออกตั๋วไม่ได้ กรุณาติดต่อร้านเพื่อคืนเงิน';
const MISMATCH_MESSAGE = 'ยอดในสลิปไม่ตรง — ติดต่อร้าน';
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
const UNKNOWN_HOLD = '00000000-0000-4000-8000-000000000142';

type Body = Record<string, unknown>;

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

function verified(
  amount: string,
  transRef: string,
  receiverMatch: 'matched' | 'not_matched' | 'unknown' = 'matched',
): SlipVerifyResult {
  return { kind: 'verified', transRef, amount, receiverMatch };
}

interface IHoldSeed {
  qty?: number;
  status?: 'held' | 'paid' | 'rejected';
  expiresInMinutes?: number;
  phone?: string;
  slipTransRef?: string | null;
}

describe('Ticket slip → issue (e2e, BRIEF-142 AC 1-9, 14)', () => {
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

  it('AC 1: a matching slip on an unexpired hold pays it once and issues 2 tickets with hashed tokens', async () => {
    const eventId = await insertEvent();
    const holdId = await insertHold(eventId);
    const paymentsBefore = await paymentCount();
    slips.next = verified('600.00', 'RT-1');

    const response = await postSlip(holdId).expect(200);

    const data = response.body.data as Body;
    expect(data).toEqual({
      holdId,
      eTicketToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      tickets: [
        { shortCode: expect.stringMatching(CODE_PATTERN), checkedInAt: null },
        { shortCode: expect.stringMatching(CODE_PATTERN), checkedInAt: null },
      ],
    });
    const hold = await holdRow(holdId);
    expect(hold).toMatchObject({ status: 'paid', slip_trans_ref: 'RT-1', slip_amount: '600.00', paid: true });

    const tickets = await ticketsOf(holdId);
    expect(tickets).toHaveLength(2);
    for (const ticket of tickets) expect(ticket.short_code).toMatch(CODE_PATTERN);
    expect(new Set(tickets.map((ticket) => ticket.short_code)).size).toBe(2);
    expect(tickets.map((ticket) => ticket.short_code)).toEqual(
      (data.tickets as Array<{ shortCode: string }>).map((ticket) => ticket.shortCode),
    );
    expect(tickets[0]?.code_hash).toBe(await sha256Hex(data.eTicketToken as string));
    expect(tickets[1]?.code_hash).not.toBe(tickets[0]?.code_hash);

    expect(await usedSlip('RT-1')).toEqual([{ owner_type: 'ticket_hold', owner_id: holdId }]);
    expect(await paymentCount()).toBe(paymentsBefore);
    const audits = await auditRows(holdId);
    expect(audits).toHaveLength(1);
    expect(audits[0]?.changed_fields).toMatchObject({ status: { from: 'held', to: 'paid' } });
  });

  it('AC 2: ฿500.00, ฿700.00 and ฿600.01 for a ฿600.00 hold are 422 SLIP_AMOUNT_MISMATCH and audited per attempt', async () => {
    const holdId = await insertHold(await insertEvent());
    slips.queue = [verified('500.00', 'RT-2A'), verified('700.00', 'RT-2B'), verified('600.01', 'RT-2C')];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await postSlip(holdId).expect(422);
      expect(response.body.code).toBe('SLIP_AMOUNT_MISMATCH');
      expect(response.body.message).toBe(MISMATCH_MESSAGE);
    }

    expect(await holdRow(holdId)).toMatchObject({ status: 'held', slip_trans_ref: null, paid: false });
    expect(await ticketsOf(holdId)).toHaveLength(0);
    expect(await usedSlipCount()).toBe(0);
    const audits = await auditRows(holdId, 'REJECT');
    expect(audits.map((row) => row.changed_fields)).toEqual([
      { reason: { from: null, to: 'SLIP_AMOUNT_MISMATCH' }, transRef: { from: null, to: 'RT-2A' }, amount: { from: null, to: '500.00' } },
      { reason: { from: null, to: 'SLIP_AMOUNT_MISMATCH' }, transRef: { from: null, to: 'RT-2B' }, amount: { from: null, to: '700.00' } },
      { reason: { from: null, to: 'SLIP_AMOUNT_MISMATCH' }, transRef: { from: null, to: 'RT-2C' }, amount: { from: null, to: '600.01' } },
    ]);
  });

  it('AC 3: a slip to another account is 422 SLIP_WRONG_RECEIVER, an unclear receiver 422 SLIP_RECEIVER_UNCLEAR', async () => {
    const holdId = await insertHold(await insertEvent());
    slips.queue = [verified('600.00', 'RT-3A', 'not_matched'), verified('600.00', 'RT-3B', 'unknown')];

    const wrong = await postSlip(holdId).expect(422);
    expect(wrong.body.code).toBe('SLIP_WRONG_RECEIVER');
    const unclear = await postSlip(holdId).expect(422);
    expect(unclear.body.code).toBe('SLIP_RECEIVER_UNCLEAR');

    expect(await holdRow(holdId)).toMatchObject({ status: 'held', slip_trans_ref: null });
    expect(await ticketsOf(holdId)).toHaveLength(0);
    expect(await usedSlipCount()).toBe(0);
    const reasons = (await auditRows(holdId, 'REJECT')).map((row) => (row.changed_fields as Body).reason);
    expect(reasons).toEqual([
      { from: null, to: 'SLIP_WRONG_RECEIVER' },
      { from: null, to: 'SLIP_RECEIVER_UNCLEAR' },
    ]);
  });

  it('AC 4: invalid, pending and unavailable slips answer the provider codes and write nothing', async () => {
    const holdId = await insertHold(await insertEvent());
    slips.queue = [{ kind: 'invalid' }, { kind: 'pending' }, { kind: 'unavailable' }];

    const invalid = await postSlip(holdId).expect(422);
    expect(invalid.body.code).toBe('SLIP_INVALID');
    const pending = await postSlip(holdId).expect(409);
    expect(pending.body.code).toBe('SLIP_PENDING');
    const unavailable = await postSlip(holdId).expect(503);
    expect(unavailable.body.code).toBe('SLIP_SERVICE_UNAVAILABLE');

    expect(await holdRow(holdId)).toMatchObject({ status: 'held', slip_trans_ref: null });
    expect(await ticketsOf(holdId)).toHaveLength(0);
    expect(await usedSlipCount()).toBe(0);
    expect(await auditRows(holdId)).toHaveLength(0);
  });

  it('AC 5: a slip already spent on a bill is 409 SLIP_ALREADY_USED and audited (I-3)', async () => {
    const holdId = await insertHold(await insertEvent());
    await spendOnBill('RT-BILL');
    slips.next = verified('600.00', 'RT-BILL');

    const response = await postSlip(holdId).expect(409);
    expect(response.body.code).toBe('SLIP_ALREADY_USED');

    expect(await holdRow(holdId)).toMatchObject({ status: 'held', slip_trans_ref: null });
    expect(await ticketsOf(holdId)).toHaveLength(0);
    expect((await usedSlip('RT-BILL'))[0]?.owner_type).toBe('payment');
    const audits = await auditRows(holdId, 'REJECT');
    expect(audits).toHaveLength(1);
    expect((audits[0]?.changed_fields as Body).reason).toEqual({ from: null, to: 'SLIP_ALREADY_USED' });
  });

  it('AC 6: a slip 5 minutes after the hold expired still issues tickets while seats are free', async () => {
    const eventId = await insertEvent();
    await insertIssuedTickets(eventId, 70);
    await insertHold(eventId, { qty: 3, phone: '0811111111' });
    await insertHold(eventId, { qty: 3, phone: '0822222222' });
    const holdId = await insertHold(eventId, { expiresInMinutes: -5 });
    slips.next = verified('600.00', 'RT-6');

    const response = await postSlip(holdId).expect(200);

    expect((response.body.data as Body).tickets).toHaveLength(2);
    expect(await holdRow(holdId)).toMatchObject({ status: 'paid', slip_trans_ref: 'RT-6', paid: true });
    expect(await ticketsOf(holdId)).toHaveLength(2);
  });

  it('AC 7: a late slip with the seats gone rejects the hold and spends the slip · a spent slip there rolls back', async () => {
    const eventId = await insertEvent();
    await insertIssuedTickets(eventId, 79);
    const holdId = await insertHold(eventId, { expiresInMinutes: -5 });
    slips.next = verified('600.00', 'RT-7');

    const response = await postSlip(holdId).expect(409);
    expect(response.body.code).toBe('HOLD_EXPIRED_SOLD_OUT');
    expect(response.body.message).toBe(SOLD_OUT_MESSAGE);
    expect(await holdRow(holdId)).toMatchObject({
      status: 'rejected',
      slip_trans_ref: 'RT-7',
      slip_amount: '600.00',
      paid: false,
    });
    expect(await usedSlip('RT-7')).toEqual([{ owner_type: 'ticket_hold', owner_id: holdId }]);
    expect(await ticketsOf(holdId)).toHaveLength(0);
    const audits = await auditRows(holdId, 'REJECT');
    expect(audits).toHaveLength(1);
    expect((audits[0]?.changed_fields as Body).reason).toEqual({ from: null, to: 'HOLD_EXPIRED_SOLD_OUT' });

    const secondHold = await insertHold(eventId, { expiresInMinutes: -5, phone: '0833333333' });
    await spendOnBill('RT-7B');
    slips.next = verified('600.00', 'RT-7B');

    const spent = await postSlip(secondHold).expect(409);
    expect(spent.body.code).toBe('SLIP_ALREADY_USED');
    expect(await holdRow(secondHold)).toMatchObject({ status: 'held', slip_trans_ref: null, slip_amount: null });
    expect(await ticketsOf(secondHold)).toHaveLength(0);
  });

  it('AC 8: the same slip again returns the same codes with new tokens, and the old link stops working', async () => {
    const holdId = await insertHold(await insertEvent());
    slips.next = verified('600.00', 'RT-1');
    const first = (await postSlip(holdId).expect(200)).body.data as Body;

    const again = (await postSlip(holdId).expect(200)).body.data as Body;

    expect(again.holdId).toBe(holdId);
    expect(again.tickets).toEqual(first.tickets);
    expect(again.eTicketToken).toEqual(expect.stringMatching(/^[A-Za-z0-9_-]{43}$/));
    expect(again.eTicketToken).not.toBe(first.eTicketToken);
    const stale = await getETicket(first.eTicketToken as string).expect(404);
    expect(stale.body.code).toBe('NOT_FOUND');
    await getETicket(again.eTicketToken as string).expect(200);
    expect(await ticketsOf(holdId)).toHaveLength(2);
    expect(await usedSlipCount()).toBe(1);
    expect(await auditRows(holdId)).toHaveLength(1);
  });

  it('AC 9: unknown hold · rejected hold · a paid hold and another slip · a paid hold and an unreadable slip', async () => {
    const eventId = await insertEvent();
    slips.next = verified('600.00', 'RT-9');
    const unknown = await postSlip(UNKNOWN_HOLD).expect(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
    expect(await usedSlipCount()).toBe(0);

    const rejectedHold = await insertHold(eventId, { status: 'rejected', expiresInMinutes: -30, slipTransRef: 'RT-OLD' });
    const callsBefore = slips.calls;
    const rejected = await postSlip(rejectedHold).expect(409);
    expect(rejected.body.code).toBe('HOLD_EXPIRED_SOLD_OUT');
    expect(rejected.body.message).toBe(SOLD_OUT_MESSAGE);
    expect(slips.calls).toBe(callsBefore);
    expect(await auditRows(rejectedHold)).toHaveLength(0);

    const paidHold = await insertHold(eventId, { status: 'paid', slipTransRef: 'RT-X', phone: '0844444444' });
    slips.next = verified('600.00', 'RT-Y');
    const otherSlip = await postSlip(paidHold).expect(409);
    expect(otherSlip.body.code).toBe('INVALID_STATE_TRANSITION');
    expect(await usedSlip('RT-Y')).toHaveLength(0);
    expect(await auditRows(paidHold, 'REJECT')).toHaveLength(1);

    const issuedHold = await insertHold(eventId, { phone: '0855555555' });
    slips.next = verified('600.00', 'RT-9B');
    const issued = (await postSlip(issuedHold).expect(200)).body.data as Body;
    slips.next = { kind: 'invalid' };
    const unreadable = await postSlip(issuedHold).expect(422);
    expect(unreadable.body.code).toBe('SLIP_INVALID');
    await getETicket(issued.eTicketToken as string).expect(200);
  });

  it('AC 14: the 11th slip POST from one IP in 10 minutes is 429 with Retry-After and never reaches EasySlip', async () => {
    const holdId = await insertHold(await insertEvent());
    slips.next = { kind: 'invalid' };
    const ip = '203.0.113.7';

    for (let attempt = 0; attempt < 10; attempt += 1) {
      await postSlip(holdId, ip).expect(422);
    }
    const limited = await postSlip(holdId, ip).expect(429);

    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(slips.calls).toBe(10);
    expect(await holdRow(holdId)).toMatchObject({ status: 'held' });
  });

  /** Each call has its own IP unless the case tests the IP limit (§6). */
  function postSlip(holdId: string, ip?: string): request.Test {
    return request(app.getHttpServer())
      .post(`/api/public/holds/${holdId}/slip`)
      .set('X-Forwarded-For', ip ?? nextIp())
      .send(SLIP);
  }

  function getETicket(token: string): request.Test {
    return request(app.getHttpServer()).get(`/api/public/tickets/${token}`).set('X-Forwarded-For', nextIp());
  }

  function nextIp(): string {
    ipCounter += 1;
    return `10.142.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  }

  /** A published ticketed event ten days ahead at ฿300.00 for 80 seats. */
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

  /** Every NOT NULL column (§6); amount = qty × ฿300.00. A paid or rejected seed carries its slip ref. */
  async function insertHold(eventId: string, seed: IHoldSeed = {}): Promise<string> {
    const status = seed.status ?? 'held';
    const slipTransRef = seed.slipTransRef ?? null;
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ticket_hold
         (event_id, buyer_name, buyer_phone, consent_at, qty, unit_price, amount, qr_payload, expires_at, status,
          slip_trans_ref, slip_amount, paid_at, phone_purge_at)
       VALUES ($1, 'บี', $2, now(), $3::int, 300.00, $3::int * 300.00, 'x', now() + make_interval(mins => $4), $5::varchar,
               $6::varchar, CASE WHEN $6::varchar IS NULL THEN NULL ELSE $3::int * 300.00 END,
               CASE WHEN $5::varchar = 'paid' THEN now() ELSE NULL END, now() + interval '30 days')
       RETURNING id`,
      [eventId, seed.phone ?? FILLER_PHONE, seed.qty ?? 2, seed.expiresInMinutes ?? 10, status, slipTransRef],
    );
    const id = rows[0]?.id;
    assert(id, 'hold inserted');
    if (slipTransRef) {
      await dataSource.query(
        `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ($1, 'ticket_hold', $2)`,
        [slipTransRef, id],
      );
    }
    return id;
  }

  /** Issued tickets, as BRIEF-140 §6: one paid hold under the filler phone and `count` ticket rows. */
  async function insertIssuedTickets(eventId: string, count: number): Promise<void> {
    const paidId = await insertHold(eventId, { qty: count, status: 'paid' });
    await dataSource.query(
      `INSERT INTO ticket (event_id, hold_id, code_hash, short_code)
       SELECT $1, $2, md5(i::text) || md5((i + 1000)::text), 'T' || lpad(i::text, 5, '0')
         FROM generate_series(1, $3::int) AS i`,
      [eventId, paidId, count],
    );
  }

  /** A bill's slip (`slip-ledger.e2e-spec.ts` pattern). */
  async function spendOnBill(transRef: string): Promise<void> {
    await dataSource.query(
      `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ($1, 'payment', uuid_generate_v4())`,
      [transRef],
    );
  }

  async function holdRow(holdId: string): Promise<Body> {
    const rows: Body[] = await dataSource.query(
      `SELECT status, slip_trans_ref, slip_amount, paid_at IS NOT NULL AS paid FROM ticket_hold WHERE id = $1`,
      [holdId],
    );
    const row = rows[0];
    assert(row, 'hold row exists');
    return row;
  }

  async function ticketsOf(holdId: string): Promise<Array<{ short_code: string; code_hash: string }>> {
    return await dataSource.query(
      `SELECT short_code, code_hash FROM ticket WHERE hold_id = $1 ORDER BY short_code`,
      [holdId],
    );
  }

  async function sha256Hex(token: string): Promise<string> {
    const rows: Array<{ hash: string }> = await dataSource.query(
      `SELECT encode(sha256(convert_to($1, 'UTF8')), 'hex') AS hash`,
      [token],
    );
    const hash = rows[0]?.hash;
    assert(hash, 'hash computed');
    return hash;
  }

  async function usedSlip(transRef: string): Promise<Array<{ owner_type: string; owner_id: string }>> {
    return await dataSource.query(`SELECT owner_type, owner_id FROM used_slip WHERE slip_trans_ref = $1`, [transRef]);
  }

  async function usedSlipCount(): Promise<number> {
    const rows: Array<{ count: number }> = await dataSource.query(
      `SELECT count(*)::int AS count FROM used_slip WHERE owner_type = 'ticket_hold'`,
    );
    return countOf(rows);
  }

  async function paymentCount(): Promise<number> {
    const rows: Array<{ count: number }> = await dataSource.query(`SELECT count(*)::int AS count FROM payment`);
    return countOf(rows);
  }

  async function auditRows(holdId: string, action?: string): Promise<Array<{ action: string; changed_fields: unknown }>> {
    return await dataSource.query(
      `SELECT action, changed_fields FROM audit_log
        WHERE entity = 'ticket_hold' AND entity_id = $1 AND ($2::text IS NULL OR action::text = $2::text)
        ORDER BY changed_at, id`,
      [holdId, action ?? null],
    );
  }

  function countOf(rows: Array<{ count: number }>): number {
    const row = rows[0];
    assert(row, 'count(*) returns one row');
    return row.count;
  }
});
