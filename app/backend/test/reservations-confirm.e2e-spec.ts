import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { ITurnstileVerifier } from '../src/modules/events/domain/ports/turnstile-verifier.port.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const BANGKOK_OFFSET_MS = 7 * HOUR_MS;
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';
const REQUEST_ROUTE = '/api/public/reservation-requests';
const PRIVATE_TITLE = 'งานส่วนตัว';

type Body = Record<string, unknown>;
type Method = 'get' | 'post' | 'patch';

/** Always-pass bot check: the public route is only the way to get a `requested` row (BRIEF-103 §6). */
class PassingTurnstileVerifier implements ITurnstileVerifier {
  public async verify(): Promise<boolean> {
    return true;
  }
}

/** The Bangkok calendar date `days` from today, `YYYY-MM-DD`. */
function bangkokDay(days: number): string {
  return new Date(Date.now() + BANGKOK_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10);
}

/** Day D+`days` at `hhmm` Bangkok time, ISO UTC. */
function local(days: number, hhmm: string): string {
  return new Date(`${bangkokDay(days)}T${hhmm}:00+07:00`).toISOString();
}

describe('Confirm or decline guest requests (e2e, BRIEF-103 AC 1-13)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let staffToken: string;
  let requestCounter = 0;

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
    requestCounter = 0;
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'Owner', 'เจ้าของ'))).accessToken;
    staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff', 'พนักงาน'))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  it('AC 1: staff confirm a seat request with seats, release and a deposit → booked, one pending deposit row', async () => {
    const id = await requestSeats(3);
    const [t1, t2] = [await seatId('T1'), await seatId('T2')];
    const response = await confirmSeats(id, [t1, t2], local(3, '21:00'), '600.00').expect(200);
    expect(response.body.data).toMatchObject({
      id,
      scope: 'seats',
      status: 'booked',
      releaseAt: local(3, '21:00'),
      seats: [
        { id: t1, label: 'T1' },
        { id: t2, label: 'T2' },
      ],
      depositStatus: 'pending',
      depositAmount: '600.00',
    });
    expect(await paymentsOf(id)).toEqual([{ kind: 'deposit', method: 'promptpay', status: 'pending', amount: '600.00' }]);
  });

  it('AC 2: a ฿0 deposit confirms with no payment row and null deposit fields', async () => {
    const id = await requestSeats(3);
    const response = await confirmSeats(id, [await seatId('T1')], null, '0.00').expect(200);
    expect(response.body.data).toMatchObject({ status: 'booked', depositStatus: null, depositAmount: null });
    expect(await paymentCount()).toBe(0);
  });

  it('AC 3: a taken night, an inactive seat, a row not requested and a whole-bar request are refused with nothing written', async () => {
    const taken = await requestSeats(4);
    await createWholeBar(local(4, '19:00'), local(5, '02:00'));
    await dataSource.query(`UPDATE table_seat SET is_active = false WHERE label = 'T3'`);
    const inactive = await requestSeats(5);
    const booked = await createSeatBooking(local(6, '20:00'));
    const wholeBarRequest = await requestWholeBar(7);
    const t1 = await seatId('T1');

    const conflict = await confirmSeats(taken, [t1], null, '100.00');
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('RESERVATION_CONFLICT');

    const badSeat = await confirmSeats(inactive, [await seatId('T3')], null, '100.00');
    expect(badSeat.status).toBe(400);
    expect(badSeat.body.code).toBe('VALIDATION_ERROR');

    const notOpen = await confirmSeats(booked.id, [t1], null, '100.00');
    expect(notOpen.status).toBe(409);
    expect(notOpen.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(notOpen.body.data).toEqual({ reason: 'not_pending' });

    const wrongScope = await confirmSeats(wholeBarRequest, [t1], null, '100.00');
    expect(wrongScope.status).toBe(409);
    expect(wrongScope.body.code).toBe('INVALID_STATE_TRANSITION');

    expect(await paymentCount()).toBe(0);
    expect(await statusOf(taken)).toBe('requested');
    expect(await statusOf(inactive)).toBe('requested');
    expect(await statusOf(booked.id)).toBe('booked');
    expect(await statusOf(wholeBarRequest)).toBe('requested');
  });

  it('AC 4: the owner confirms a whole-bar request with a fee and a deposit → booked, two pending rows, one private event', async () => {
    const id = await requestWholeBar(5);
    const response = await confirmWholeBar(id, '5000.00', '3000.00').expect(200);
    expect(response.body.data).toMatchObject({
      id,
      scope: 'whole_bar',
      status: 'booked',
      depositStatus: 'pending',
      depositAmount: '3000.00',
    });
    expect(await paymentsOf(id)).toEqual([
      { kind: 'deposit', method: 'promptpay', status: 'pending', amount: '3000.00' },
      { kind: 'fee', method: 'promptpay', status: 'pending', amount: '5000.00' },
    ]);
    expect(await eventsOf(id)).toEqual([
      {
        kind: 'private',
        status: 'published',
        title: PRIVATE_TITLE,
        starts_at: local(5, '19:00'),
        ends_at: local(6, '02:00'),
      },
    ]);
  });

  it('AC 5: fee 0 and deposit 0 confirm with no payment row, still a private event', async () => {
    const id = await requestWholeBar(6);
    const response = await confirmWholeBar(id, '0.00', '0.00').expect(200);
    expect(response.body.data).toMatchObject({ status: 'booked', depositStatus: null, depositAmount: null });
    expect(await paymentCount()).toBe(0);
    expect(await eventsOf(id)).toHaveLength(1);
  });

  it('AC 6: a whole-bar confirm lists what is in the way — seat bookings, another whole bar, or nothing for a ticketed event', async () => {
    const [bySeats, byWholeBar, byEvent] = [await requestWholeBar(7), await requestWholeBar(8), await requestWholeBar(9)];
    const first = await createSeatBooking(local(7, '20:00'), 'T1');
    const second = await createSeatBooking(local(7, '20:30'), 'T2');
    const other = await createWholeBar(local(8, '19:00'), local(9, '02:00'));
    const event = await createTicketedEvent(local(9, '20:00'), local(9, '23:00'));
    await asOwner('post', `/events/${event}/publish`).expect(200);
    const eventsBefore = await eventCount();

    const seatsResponse = await confirmWholeBar(bySeats, '5000.00', '3000.00');
    expect(seatsResponse.status).toBe(409);
    expect(seatsResponse.body.code).toBe('RESERVATION_CONFLICT');
    expect(seatsResponse.body.data).toEqual({
      overlapping: [
        { id: first.id, guestName: 'คุณเอ', startsAt: local(7, '20:00'), seats: ['T1'] },
        { id: second.id, guestName: 'คุณเอ', startsAt: local(7, '20:30'), seats: ['T2'] },
      ],
    });

    const wholeBarResponse = await confirmWholeBar(byWholeBar, '5000.00', '3000.00');
    expect(wholeBarResponse.status).toBe(409);
    expect(wholeBarResponse.body.code).toBe('RESERVATION_CONFLICT');
    expect(wholeBarResponse.body.data).toEqual({
      overlapping: [{ id: other.id, guestName: 'งานวันเกิด', startsAt: local(8, '19:00'), seats: [] }],
    });

    const eventResponse = await confirmWholeBar(byEvent, '5000.00', '3000.00');
    expect(eventResponse.status).toBe(409);
    expect(eventResponse.body.code).toBe('RESERVATION_CONFLICT');
    expect(eventResponse.body.data).toEqual({ overlapping: [] });

    for (const id of [bySeats, byWholeBar, byEvent]) expect(await statusOf(id)).toBe('requested');
    expect(await paymentCount()).toBe(0);
    expect(await eventCount()).toBe(eventsBefore);
  });

  it('AC 7: the owner route on a seat request is 404; staff on the whole-bar confirm route are 403', async () => {
    const seatRequest = await requestSeats(3);
    const wholeBarRequest = await requestWholeBar(5);

    const missing = await confirmWholeBar(seatRequest, '0.00', '0.00');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('NOT_FOUND');

    const forbidden = await as(staffToken, 'post', `/reservations/whole-bar/${wholeBarRequest}/confirm`).send({
      feeAmount: '0.00',
      depositAmount: '0.00',
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('FORBIDDEN');
    expect(await statusOf(wholeBarRequest)).toBe('requested');
  });

  it('AC 8: staff decline a seat or whole-bar request; a second decline or a booked row is not_pending', async () => {
    const seatRequest = await requestSeats(3);
    const wholeBarRequest = await requestWholeBar(5);
    const booked = await createSeatBooking(local(6, '20:00'));
    const before = await phoneOf(seatRequest);
    expect(before.guest_phone).not.toBeNull();

    for (const id of [seatRequest, wholeBarRequest]) {
      const declined = await asStaff('post', `/reservations/${id}/decline`).expect(200);
      expect(declined.body.data).toMatchObject({ id, status: 'declined' });
    }
    expect(await phoneOf(seatRequest)).toEqual(before);

    for (const id of [seatRequest, booked.id]) {
      const refused = await asStaff('post', `/reservations/${id}/decline`);
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe('RESERVATION_NOT_OPEN');
      expect(refused.body.data).toEqual({ reason: 'not_pending' });
    }
    expect(await paymentCount()).toBe(0);
    expect(await eventCount()).toBe(0);
  });

  it('AC 9: an owner-entered whole bar gets a private event that follows its times and is cancelled with it', async () => {
    const created = await createWholeBar(local(10, '19:00'), local(10, '23:00'));
    expect(await eventsOf(created.id)).toEqual([
      {
        kind: 'private',
        status: 'published',
        title: PRIVATE_TITLE,
        starts_at: local(10, '19:00'),
        ends_at: local(10, '23:00'),
      },
    ]);

    await asOwner('patch', `/reservations/whole-bar/${created.id}`)
      .send({ ...wholeBarBody(local(10, '20:00'), local(11, '01:00')) })
      .expect(200);
    expect(await eventsOf(created.id)).toEqual([
      {
        kind: 'private',
        status: 'published',
        title: PRIVATE_TITLE,
        starts_at: local(10, '20:00'),
        ends_at: local(11, '01:00'),
      },
    ]);

    await asOwner('post', `/reservations/whole-bar/${created.id}/cancel`).expect(200);
    expect(await eventsOf(created.id)).toEqual([
      {
        kind: 'private',
        status: 'cancelled',
        title: PRIVATE_TITLE,
        starts_at: local(10, '20:00'),
        ends_at: local(11, '01:00'),
      },
    ]);
  });

  it('AC 10: two confirms of one request at once — one 200, the other not_pending, nothing doubled', async () => {
    const seatRequest = await requestSeats(11);
    const [t1, t2] = [await seatId('T1'), await seatId('T2')];
    const seatResults = await Promise.all([
      confirmSeats(seatRequest, [t1], null, '600.00'),
      confirmSeats(seatRequest, [t2], null, '600.00'),
    ]);
    expect(seatResults.map((response) => response.status).sort()).toEqual([200, 409]);
    const seatLoser = seatResults.find((response) => response.status === 409);
    expect(seatLoser?.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(seatLoser?.body.data).toEqual({ reason: 'not_pending' });
    expect(await seatRowCount(seatRequest)).toBe(1);
    expect(await paymentsOf(seatRequest)).toHaveLength(1);

    const wholeBarRequest = await requestWholeBar(13);
    const wholeBarResults = await Promise.all([
      confirmWholeBar(wholeBarRequest, '5000.00', '3000.00'),
      confirmWholeBar(wholeBarRequest, '5000.00', '3000.00'),
    ]);
    expect(wholeBarResults.map((response) => response.status).sort()).toEqual([200, 409]);
    const wholeBarLoser = wholeBarResults.find((response) => response.status === 409);
    expect(wholeBarLoser?.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(wholeBarLoser?.body.data).toEqual({ reason: 'not_pending' });
    expect(await eventsOf(wholeBarRequest)).toHaveLength(1);
    const payments = await paymentsOf(wholeBarRequest);
    expect(payments.filter((payment) => payment.kind === 'fee')).toHaveLength(1);
    expect(payments.filter((payment) => payment.kind === 'deposit')).toHaveLength(1);
  });

  it('AC 11: a whole-bar confirm and a seat booking on the same night at once — one wins, the other is RESERVATION_CONFLICT', async () => {
    const t1 = await seatId('T1');
    for (let night = 0; night < 5; night += 1) {
      const day = 12 + night * 10;
      const wholeBarRequest = await requestWholeBar(day);
      const results = await Promise.all([
        confirmWholeBar(wholeBarRequest, '0.00', '0.00'),
        asStaff('post', '/reservations').send(seatBody([t1], local(day, '21:00'), null)),
      ]);
      const won = results.filter((response) => response.status === 200 || response.status === 201);
      const lost = results.filter((response) => response.status === 409);
      expect(won).toHaveLength(1);
      expect(lost).toHaveLength(1);
      expect(lost[0]?.body.code).toBe('RESERVATION_CONFLICT');
    }
  });

  it('AC 12: the list carries depositStatus / depositAmount from the deposit row, null without one, and never the fee', async () => {
    const withDeposit = await requestSeats(3);
    await confirmSeats(withDeposit, [await seatId('T1')], null, '600.00').expect(200);
    const wholeBar = await requestWholeBar(5);
    await confirmWholeBar(wholeBar, '0.00', '0.00').expect(200);
    const staffBooking = await createSeatBooking(local(7, '20:00'), 'T2');

    const listed = await asStaff(
      'get',
      `/reservations?from=${encodeURIComponent(local(2, '12:00'))}&to=${encodeURIComponent(local(9, '12:00'))}`,
    ).expect(200);
    const byId = new Map((listed.body.data as Body[]).map((row) => [row.id, row]));
    expect(byId.get(withDeposit)).toMatchObject({ depositStatus: 'pending', depositAmount: '600.00' });
    expect(byId.get(wholeBar)).toMatchObject({ depositStatus: null, depositAmount: null });
    expect(byId.get(staffBooking.id)).toMatchObject({ depositStatus: null, depositAmount: null });

    const feeOnly = await requestWholeBar(20);
    await confirmWholeBar(feeOnly, '5000.00', '0.00').expect(200);
    const feeList = await asStaff(
      'get',
      `/reservations?from=${encodeURIComponent(local(19, '12:00'))}&to=${encodeURIComponent(local(21, '12:00'))}`,
    ).expect(200);
    expect((feeList.body.data as Body[]).find((row) => row.id === feeOnly)).toMatchObject({
      depositStatus: null,
      depositAmount: null,
    });
  });

  it('AC 13: the private event is listed for staff, not publicly, and cannot be edited or published', async () => {
    const created = await createWholeBar(local(10, '19:00'), local(10, '23:00'));
    const [event] = await dataSource.query(`SELECT id FROM event WHERE reservation_id = $1`, [created.id]);
    const eventId = (event as { id: string } | undefined)?.id ?? '';
    expect(eventId).not.toBe('');

    const staffList = await asOwner('get', '/events').expect(200);
    expect(staffList.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: eventId, kind: 'private', title: PRIVATE_TITLE })]),
    );

    const publicList = await request(app.getHttpServer()).get('/api/public/events').expect(200);
    expect(JSON.stringify(publicList.body.data)).not.toContain(eventId);

    const patched = await asOwner('patch', `/events/${eventId}`).send({
      kind: 'open',
      categoryId: null,
      title: 'เปลี่ยนชื่อ',
      posterKey: null,
      description: null,
      startsAt: local(10, '19:00'),
      endsAt: local(10, '23:00'),
      performer: null,
      performerFee: null,
    });
    expect(patched.status).toBe(409);
    expect(patched.body.code).toBe('INVALID_STATE_TRANSITION');

    const published = await asOwner('post', `/events/${eventId}/publish`);
    expect(published.status).toBe(409);
    expect(published.body.code).toBe('INVALID_STATE_TRANSITION');
  });

  function as(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  function asOwner(method: Method, path: string): request.Test {
    return as(ownerToken, method, path);
  }

  function asStaff(method: Method, path: string): request.Test {
    return as(staffToken, method, path);
  }

  function confirmSeats(id: string, tableSeatIds: string[], releaseAt: string | null, depositAmount: string): request.Test {
    return asStaff('post', `/reservations/${id}/confirm`).send({ tableSeatIds, releaseAt, depositAmount });
  }

  function confirmWholeBar(id: string, feeAmount: string, depositAmount: string): request.Test {
    return asOwner('post', `/reservations/whole-bar/${id}/confirm`).send({ feeAmount, depositAmount });
  }

  function seatBody(tableSeatIds: string[], startsAt: string, releaseAt: string | null): Body {
    return {
      tableSeatIds,
      startsAt,
      releaseAt,
      guestName: 'คุณเอ',
      guestPhone: '081-234-5678',
      headcount: 4,
      note: null,
    };
  }

  function wholeBarBody(startsAt: string, endsAt: string): Body {
    return { startsAt, endsAt, guestName: 'งานวันเกิด', guestPhone: null, headcount: 30, note: null };
  }

  async function createSeatBooking(startsAt: string, label = 'T1'): Promise<{ id: string }> {
    const created = await asStaff('post', '/reservations')
      .send(seatBody([await seatId(label)], startsAt, null))
      .expect(201);
    return { id: created.body.data.id as string };
  }

  async function createWholeBar(startsAt: string, endsAt: string): Promise<{ id: string }> {
    const created = await asOwner('post', '/reservations/whole-bar').send(wholeBarBody(startsAt, endsAt)).expect(201);
    return { id: created.body.data.id as string };
  }

  async function createTicketedEvent(startsAt: string, endsAt: string): Promise<string> {
    const created = await asOwner('post', '/events')
      .send({
        kind: 'ticketed',
        categoryId: null,
        title: 'Concert',
        posterKey: null,
        description: null,
        startsAt,
        endsAt,
        performer: null,
        performerFee: null,
      })
      .expect(201);
    return created.body.data.id as string;
  }

  /** A guest seat request on D+`day` 20:00 (public route: own address and phone each, under the limits). */
  async function requestSeats(day: number): Promise<string> {
    return await postRequest({ scope: 'seats', startsAt: local(day, '20:00'), headcount: 6, note: null });
  }

  /** A guest whole-bar request on D+`day` 19:00 → next day 02:00. */
  async function requestWholeBar(day: number): Promise<string> {
    return await postRequest({
      scope: 'whole_bar',
      startsAt: local(day, '19:00'),
      endsAt: local(day + 1, '02:00'),
      headcount: 40,
      note: null,
    });
  }

  async function postRequest(fields: Body): Promise<string> {
    requestCounter += 1;
    const response = await request(app.getHttpServer())
      .post(REQUEST_ROUTE)
      .set('X-Forwarded-For', `198.51.100.${requestCounter}`)
      .send({
        guestName: 'ทดสอบ',
        guestPhone: `08000000${String(requestCounter).padStart(2, '0')}`,
        consent: true,
        turnstileToken: TOKEN,
        ...fields,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  async function seatId(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${label} missing`);
    return id;
  }

  async function statusOf(id: string): Promise<string> {
    const rows: Array<{ status: string }> = await dataSource.query(`SELECT status FROM reservation WHERE id = $1`, [id]);
    return rows[0]?.status ?? 'missing';
  }

  async function phoneOf(id: string): Promise<Body> {
    const rows: Body[] = await dataSource.query(
      `SELECT guest_phone, to_json(phone_purge_at) #>> '{}' AS phone_purge_at FROM reservation WHERE id = $1`,
      [id],
    );
    return rows[0] ?? {};
  }

  async function paymentsOf(id: string): Promise<Array<{ kind: string; method: string; status: string; amount: string }>> {
    return await dataSource.query(
      `SELECT kind, method, status, amount::text AS amount FROM reservation_payment WHERE reservation_id = $1 ORDER BY kind`,
      [id],
    );
  }

  async function paymentCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM reservation_payment`);
    return Number(rows[0]?.count);
  }

  async function eventCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM event`);
    return Number(rows[0]?.count);
  }

  async function seatRowCount(id: string): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(
      `SELECT count(*) FROM reservation_seat WHERE reservation_id = $1`,
      [id],
    );
    return Number(rows[0]?.count);
  }

  async function eventsOf(
    reservationId: string,
  ): Promise<Array<{ kind: string; status: string; title: string; starts_at: string; ends_at: string }>> {
    const rows: Array<{ kind: string; status: string; title: string; starts_at: string; ends_at: string }> =
      await dataSource.query(
        `SELECT kind, status, title, to_json(starts_at) #>> '{}' AS starts_at, to_json(ends_at) #>> '{}' AS ends_at
           FROM event WHERE reservation_id = $1`,
        [reservationId],
      );
    return rows.map((row) => ({
      ...row,
      starts_at: new Date(row.starts_at).toISOString(),
      ends_at: new Date(row.ends_at).toISOString(),
    }));
  }
});
