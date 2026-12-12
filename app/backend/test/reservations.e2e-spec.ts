import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const BANGKOK_OFFSET_MS = 7 * HOUR_MS;
const PHONE = '081-234-5678';

type Body = Record<string, unknown>;
type Method = 'get' | 'post' | 'patch';

/** The Bangkok calendar date `days` from today, `YYYY-MM-DD`. */
function bangkokDay(days: number): string {
  return new Date(Date.now() + BANGKOK_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10);
}

/** Day D+`days` at `hhmm` Bangkok time, as the API returns it (ISO, UTC). */
function local(days: number, hhmm: string): string {
  return new Date(`${bangkokDay(days)}T${hhmm}:00+07:00`).toISOString();
}

function plus(iso: string, ms: number): string {
  return new Date(Date.parse(iso) + ms).toISOString();
}

describe('Staff bookings API (e2e, BRIEF-100 AC 1-9, 13-16)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let staffToken: string;
  let noGroupToken: string;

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
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'Owner', 'เจ้าของ'))).accessToken;
    staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff', 'พนักงาน'))).accessToken;
    noGroupToken = (await staffSession(app, await insertStaff(dataSource, 'x', null))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  describe('AC 1: create a seat booking', () => {
    it('books two seats, sets the purge date from the phone, leaves it null without one', async () => {
      const [t1, t2] = [await seatId('T1'), await seatId('T2')];
      const body = seatBody([t1, t2], local(1, '20:00'), local(1, '21:00'));
      const created = await asStaff('post', '/reservations').send(body).expect(201);
      expect(created.body.data).toEqual({
        id: expect.any(String),
        scope: 'seats',
        source: 'staff',
        status: 'booked',
        startsAt: body.startsAt,
        releaseAt: body.releaseAt,
        endsAt: null,
        guestName: 'คุณเอ',
        guestPhone: PHONE,
        headcount: 4,
        note: 'ขอโต๊ะริมหน้าต่าง',
        seats: [
          { id: t1, label: 'T1' },
          { id: t2, label: 'T2' },
        ],
        visitId: null,
        depositStatus: null,
        depositAmount: null,
        feeStatus: null,
        feeAmount: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(await purgeAt(created.body.data.id as string)).toBe(plus(body.startsAt as string, 30 * DAY_MS));

      const noPhone = await asStaff('post', '/reservations')
        .send({ ...body, guestPhone: null })
        .expect(201);
      expect(noPhone.body.data.guestPhone).toBeNull();
      expect(await purgeAt(noPhone.body.data.id as string)).toBeNull();
    });
  });

  describe('AC 2: invalid seat bookings', () => {
    it('refuses each bad body with 400 and writes nothing', async () => {
      await dataSource.query(`UPDATE table_seat SET is_active = false WHERE label = 'T3'`);
      const t1 = await seatId('T1');
      const startsAt = local(1, '20:00');
      const valid = seatBody([t1], startsAt, local(1, '21:00'));
      const bodies: Body[] = [
        { ...valid, tableSeatIds: [await seatId('T3')] },
        { ...valid, tableSeatIds: [UNKNOWN] },
        { ...valid, tableSeatIds: [] },
        { ...valid, releaseAt: startsAt },
        { ...valid, endsAt: local(1, '23:00') },
        { ...valid, headcount: 0 },
        { ...valid, guestPhone: 'call me' },
        { ...valid, releaseAt: plus(startsAt, 13 * HOUR_MS) },
      ];
      for (const body of bodies) {
        const response = await asStaff('post', '/reservations').send(body).expect(400);
        expect(response.body.code).toBe('VALIDATION_ERROR');
      }
      expect(await reservationCount()).toBe(0);
    });
  });

  describe('AC 3: a confirmed whole bar blocks overlapping seat bookings', () => {
    it('refuses create, PATCH and extend over a booked or arrived whole bar, not a cancelled one', async () => {
      const wholeBar = await createWholeBar(local(0, '19:00'), local(1, '02:00'));
      const t1 = await seatId('T1');

      const blocked = await asStaff('post', '/reservations').send(seatBody([t1], local(0, '20:00'), null)).expect(409);
      expect(blocked.body).toMatchObject({ code: 'RESERVATION_CONFLICT', data: null });
      expect(await reservationCount()).toBe(1);

      const nextNight = await createSeatBooking(seatBody([t1], local(1, '20:00'), null));
      const moved = await asStaff('patch', `/reservations/${nextNight.id as string}`)
        .send(seatBody([t1], local(0, '21:00'), null))
        .expect(409);
      expect(moved.body.code).toBe('RESERVATION_CONFLICT');
      expect(await startsAtOf(nextNight.id as string)).toBe(nextNight.startsAt);

      const early = await createSeatBooking(seatBody([t1], local(0, '18:00'), local(0, '18:30')));
      const extended = await asStaff('post', `/reservations/${early.id as string}/extend`)
        .send({ minutes: 60 })
        .expect(409);
      expect(extended.body.code).toBe('RESERVATION_CONFLICT');
      expect(await releaseAtOf(early.id as string)).toBe(early.releaseAt);

      await setStatus(wholeBar.id as string, 'cancelled');
      await asStaff('post', '/reservations').send(seatBody([t1], local(0, '20:00'), null)).expect(201);

      await setStatus(wholeBar.id as string, 'arrived');
      const arrived = await asStaff('post', '/reservations').send(seatBody([t1], local(0, '20:00'), null)).expect(409);
      expect(arrived.body.code).toBe('RESERVATION_CONFLICT');
    });
  });

  describe('AC 4: owner enters a whole bar', () => {
    it('creates a booked whole-bar row with no seats', async () => {
      const body = wholeBarBody(local(2, '19:00'), local(3, '02:00'));
      const created = await asOwner('post', '/reservations/whole-bar').send(body).expect(201);
      expect(created.body.data).toMatchObject({
        scope: 'whole_bar',
        source: 'staff',
        status: 'booked',
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        releaseAt: null,
        guestName: 'งานวันเกิด',
        headcount: 30,
        seats: [],
        visitId: null,
      });
    });
  });

  describe('AC 5: whole bar over existing bookings', () => {
    it('lists the overlapping seat bookings, then the overlapping whole bar', async () => {
      const first = await createSeatBooking(seatBody([await seatId('T1')], local(3, '20:00'), null));
      const second = await createSeatBooking(seatBody([await seatId('T2')], local(3, '20:30'), null));
      const otherNight = await createWholeBar(local(4, '19:00'), local(5, '02:00'));

      const overSeats = await asOwner('post', '/reservations/whole-bar')
        .send(wholeBarBody(local(3, '18:00'), local(3, '23:00')))
        .expect(409);
      expect(overSeats.body.code).toBe('RESERVATION_CONFLICT');
      expect(overSeats.body.data).toEqual({
        overlapping: [
          { id: first.id, guestName: 'คุณเอ', startsAt: first.startsAt, seats: ['T1'] },
          { id: second.id, guestName: 'คุณเอ', startsAt: second.startsAt, seats: ['T2'] },
        ],
      });

      const overWholeBar = await asOwner('post', '/reservations/whole-bar')
        .send(wholeBarBody(local(4, '20:00'), local(4, '23:00')))
        .expect(409);
      expect(overWholeBar.body.data).toEqual({
        overlapping: [{ id: otherNight.id, guestName: 'งานวันเกิด', startsAt: otherNight.startsAt, seats: [] }],
      });
      expect(await reservationCount()).toBe(3);
    });
  });

  describe('AC 5b: whole bar over a published ticketed event', () => {
    it('refuses it with an empty overlapping list', async () => {
      const event = await createTicketedEvent(local(12, '20:00'), local(12, '23:00'));
      await asOwner('post', `/events/${event}/publish`).expect(200);

      const refused = await asOwner('post', '/reservations/whole-bar')
        .send(wholeBarBody(local(12, '18:00'), local(13, '02:00')))
        .expect(409);
      expect(refused.body).toMatchObject({ code: 'RESERVATION_CONFLICT', data: { overlapping: [] } });
      expect(await reservationCount()).toBe(0);
    });
  });

  describe('AC 6: seat booking and whole bar at once', () => {
    it('lets exactly one through on each night', async () => {
      const t1 = await seatId('T1');
      for (let repeat = 0; repeat < 5; repeat += 1) {
        const night = 5 + repeat * 10;
        const results = await Promise.all([
          asStaff('post', '/reservations').send(seatBody([t1], local(night, '20:00'), null)),
          asOwner('post', '/reservations/whole-bar').send(wholeBarBody(local(night, '18:00'), local(night, '23:00'))),
        ]);
        expectOneWinner(results, 201);
      }
    });
  });

  describe('AC 6b: moving a booking onto a night while a whole bar is entered', () => {
    it('lets exactly one through on each night', async () => {
      const t1 = await seatId('T1');
      for (let repeat = 0; repeat < 5; repeat += 1) {
        const night = 9 + repeat * 10;
        const booking = await createSeatBooking(seatBody([t1], local(7 + repeat * 10, '20:00'), null));
        const results = await Promise.all([
          asStaff('patch', `/reservations/${booking.id as string}`).send(seatBody([t1], local(night, '20:00'), null)),
          asOwner('post', '/reservations/whole-bar').send(wholeBarBody(local(night, '18:00'), local(night, '23:00'))),
        ]);
        expectOneWinner(results, null);
      }
    });
  });

  describe('AC 7: edit a booking', () => {
    it('updates a booked row and recomputes the purge date; refuses cancelled and arrived rows', async () => {
      const booking = await createSeatBooking(seatBody([await seatId('T1')], local(1, '20:00'), null));
      const t2 = await seatId('T2');
      const changed: Body = {
        ...seatBody([t2], local(2, '21:00'), local(2, '22:00')),
        guestName: 'คุณบี',
        guestPhone: '089-999-0000',
        headcount: 6,
        note: '  ',
      };
      const updated = await asStaff('patch', `/reservations/${booking.id as string}`).send(changed).expect(200);
      expect(updated.body.data).toMatchObject({
        id: booking.id,
        status: 'booked',
        startsAt: changed.startsAt,
        releaseAt: changed.releaseAt,
        guestName: 'คุณบี',
        guestPhone: '089-999-0000',
        headcount: 6,
        note: null,
        seats: [{ id: t2, label: 'T2' }],
      });
      expect(await purgeAt(booking.id as string)).toBe(plus(changed.startsAt as string, 30 * DAY_MS));

      for (const status of ['cancelled', 'arrived']) {
        await setStatus(booking.id as string, status);
        const refused = await asStaff('patch', `/reservations/${booking.id as string}`).send(changed).expect(409);
        expect(refused.body).toMatchObject({ code: 'RESERVATION_NOT_OPEN', data: { reason: 'not_pending' } });
      }
    });
  });

  describe('AC 8: extend the release time', () => {
    it('adds minutes to the release, starts from startsAt without one, refuses a whole bar', async () => {
      const t1 = await seatId('T1');
      const withRelease = await createSeatBooking(seatBody([t1], local(1, '20:00'), local(1, '21:00')));
      const extended = await asStaff('post', `/reservations/${withRelease.id as string}/extend`)
        .send({ minutes: 30 })
        .expect(200);
      expect(extended.body.data.releaseAt).toBe(local(1, '21:30'));

      const noRelease = await createSeatBooking(seatBody([t1], local(2, '20:00'), null));
      const fromStart = await asStaff('post', `/reservations/${noRelease.id as string}/extend`)
        .send({ minutes: 15 })
        .expect(200);
      expect(fromStart.body.data.releaseAt).toBe(plus(local(2, '20:00'), 15 * MINUTE_MS));

      const wholeBar = await createWholeBar(local(3, '19:00'), local(4, '02:00'));
      const refused = await asStaff('post', `/reservations/${wholeBar.id as string}/extend`)
        .send({ minutes: 30 })
        .expect(409);
      expect(refused.body.code).toBe('INVALID_STATE_TRANSITION');
    });
  });

  describe('AC 9: cancel a booking', () => {
    it('cancels once, refuses the second time', async () => {
      const booking = await createSeatBooking(seatBody([await seatId('T1')], local(1, '20:00'), null));
      const cancelled = await asStaff('post', `/reservations/${booking.id as string}/cancel`).expect(200);
      expect(cancelled.body.data.status).toBe('cancelled');
      const again = await asStaff('post', `/reservations/${booking.id as string}/cancel`).expect(409);
      expect(again.body).toMatchObject({ code: 'RESERVATION_NOT_OPEN', data: { reason: 'not_pending' } });
    });
  });

  describe('AC 13: list bookings', () => {
    it('returns rows starting in [from, to), ordered, every status, with the PS7 fields', async () => {
      const t1 = await seatId('T1');
      const tonight = await createSeatBooking(seatBody([t1], local(1, '20:00'), local(1, '21:00')));
      const tomorrow = await createSeatBooking(seatBody([t1], local(2, '20:00'), null));
      await asStaff('post', `/reservations/${tomorrow.id as string}/cancel`).expect(200);
      await createSeatBooking(seatBody([t1], local(3, '00:00'), null));
      await createSeatBooking(seatBody([t1], local(9, '20:00'), null));

      const listed = await asStaff('get', '/reservations')
        .query({ from: local(1, '00:00'), to: local(3, '00:00') })
        .expect(200);
      expect(listed.body.data.map((row: Body) => [row.id, row.status])).toEqual([
        [tonight.id, 'booked'],
        [tomorrow.id, 'cancelled'],
      ]);
      expect(listed.body.data[0]).toMatchObject({
        source: 'staff',
        seats: [{ id: t1, label: 'T1' }],
        releaseAt: tonight.releaseAt,
        guestPhone: PHONE,
        depositStatus: null,
        depositAmount: null,
      });

      await asStaff('get', '/reservations').query({ from: 'bad', to: local(3, '00:00') }).expect(400);
      await asStaff('get', '/reservations')
        .query({ from: local(1, '00:00'), to: local(33, '00:00') })
        .expect(400);
    });
  });

  describe('AC 14: access', () => {
    it('keeps whole-bar routes from Staff, every route from a user without reservation:write, 404s unknown ids', async () => {
      const t1 = await seatId('T1');
      const wholeBar = wholeBarBody(local(1, '19:00'), local(2, '02:00'));
      const seats = seatBody([t1], local(1, '20:00'), null);

      expectForbidden(await asStaff('post', '/reservations/whole-bar').send(wholeBar));
      expectForbidden(await asStaff('patch', `/reservations/whole-bar/${UNKNOWN}`).send(wholeBar));
      expectForbidden(await asStaff('post', `/reservations/whole-bar/${UNKNOWN}/cancel`));

      const routes: Array<[Method, string, Body | undefined]> = [
        ['get', `/reservations?from=${encodeURIComponent(local(1, '00:00'))}&to=${encodeURIComponent(local(2, '00:00'))}`, undefined],
        ['post', '/reservations', seats],
        ['patch', `/reservations/${UNKNOWN}`, seats],
        ['post', `/reservations/${UNKNOWN}/extend`, { minutes: 30 }],
        ['post', `/reservations/${UNKNOWN}/cancel`, undefined],
        ['post', `/reservations/${UNKNOWN}/arrive`, { tableSeatId: t1 }],
        ['post', '/reservations/whole-bar', wholeBar],
        ['patch', `/reservations/whole-bar/${UNKNOWN}`, wholeBar],
        ['post', `/reservations/whole-bar/${UNKNOWN}/cancel`, undefined],
      ];
      for (const [method, path, body] of routes) {
        expectForbidden(await as(noGroupToken, method, path).send(body));
      }

      const unknown: Array<[Method, string, Body | undefined]> = [
        ['patch', `/reservations/${UNKNOWN}`, seats],
        ['post', `/reservations/${UNKNOWN}/extend`, { minutes: 30 }],
        ['post', `/reservations/${UNKNOWN}/cancel`, undefined],
        ['post', `/reservations/${UNKNOWN}/arrive`, { tableSeatId: t1 }],
        ['patch', `/reservations/whole-bar/${UNKNOWN}`, wholeBar],
        ['post', `/reservations/whole-bar/${UNKNOWN}/cancel`, undefined],
      ];
      for (const [method, path, body] of unknown) {
        const response = await asOwner(method, path).send(body).expect(404);
        expect(response.body.code).toBe('NOT_FOUND');
      }
    });
  });

  describe('AC 14b: routes keep to their scope', () => {
    it('refuses staff edits on a whole bar, 404s an owner whole-bar route on a seat row, arrives either', async () => {
      const t1 = await seatId('T1');
      const wholeBar = await createWholeBar(local(1, '19:00'), local(2, '02:00'));
      const seatBooking = await createSeatBooking(seatBody([t1], local(3, '20:00'), null));
      const id = wholeBar.id as string;

      const staffWrites: Array<[Method, string, Body | undefined]> = [
        ['patch', `/reservations/${id}`, seatBody([t1], local(1, '20:00'), null)],
        ['post', `/reservations/${id}/extend`, { minutes: 30 }],
        ['post', `/reservations/${id}/cancel`, undefined],
      ];
      for (const [method, path, body] of staffWrites) {
        const response = await asStaff(method, path).send(body).expect(409);
        expect(response.body.code).toBe('INVALID_STATE_TRANSITION');
      }
      expect(await rowOf(id)).toMatchObject({ status: 'booked', scope: 'whole_bar', starts_at: wholeBar.startsAt });

      const ownerOnSeat = await asOwner('patch', `/reservations/whole-bar/${seatBooking.id as string}`)
        .send(wholeBarBody(local(3, '19:00'), local(3, '23:00')))
        .expect(404);
      expect(ownerOnSeat.body.code).toBe('NOT_FOUND');

      const arrived = await asStaff('post', `/reservations/${id}/arrive`)
        .send({ tableSeatId: await seatId('C1') })
        .expect(200);
      expect(arrived.body.data.reservation.status).toBe('arrived');
    });
  });

  describe('AC 15: ticketed publish and whole bar at once', () => {
    it('lets exactly one through on each night', async () => {
      for (let repeat = 0; repeat < 5; repeat += 1) {
        const night = 6 + repeat * 10;
        const event = await createTicketedEvent(local(night, '20:00'), local(night, '23:00'));
        const results = await Promise.all([
          asOwner('post', `/events/${event}/publish`),
          asOwner('post', '/reservations/whole-bar').send(wholeBarBody(local(night, '18:00'), local(night + 1, '02:00'))),
        ]);
        expectOneWinner(results, null);
      }
    });
  });

  describe('AC 16: owner whole-bar edit, cancel and replays', () => {
    it('edits and cancels a whole bar; a replayed key returns the same booking once', async () => {
      const wholeBar = await createWholeBar(local(30, '19:00'), local(31, '02:00'));
      const id = wholeBar.id as string;
      const edited = await asOwner('patch', `/reservations/whole-bar/${id}`)
        .send(wholeBarBody(local(30, '19:00'), local(31, '03:00')))
        .expect(200);
      expect(edited.body.data).toMatchObject({ id, endsAt: local(31, '03:00'), status: 'booked' });
      const cancelled = await asOwner('post', `/reservations/whole-bar/${id}/cancel`).expect(200);
      expect(cancelled.body.data.status).toBe('cancelled');

      const key = randomUUID();
      const seats = seatBody([await seatId('T1')], local(31, '20:00'), null);
      const first = await asStaff('post', '/reservations').set('Idempotency-Key', key).send(seats).expect(201);
      const replay = await asStaff('post', '/reservations').set('Idempotency-Key', key).send(seats).expect(201);
      expect(replay.body.data).toEqual(first.body.data);
      expect(await reservationCount()).toBe(2);

      const wholeBarKey = randomUUID();
      const another = wholeBarBody(local(33, '19:00'), local(34, '02:00'));
      const created = await asOwner('post', '/reservations/whole-bar')
        .set('Idempotency-Key', wholeBarKey)
        .send(another)
        .expect(201);
      const replayed = await asOwner('post', '/reservations/whole-bar')
        .set('Idempotency-Key', wholeBarKey)
        .send(another)
        .expect(201);
      expect(replayed.body.data).toEqual(created.body.data);
      expect(await reservationCount()).toBe(3);
    });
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

  function expectForbidden(response: request.Response): void {
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  }

  /** One request of the pair wins (`winner` status, or any 2xx when null); the other gets 409 RESERVATION_CONFLICT. */
  function expectOneWinner(results: request.Response[], winner: number | null): void {
    const won = results.filter((response) => (winner === null ? response.status < 300 : response.status === winner));
    const lost = results.filter((response) => response.status === 409);
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect(lost[0]?.body.code).toBe('RESERVATION_CONFLICT');
  }

  function seatBody(tableSeatIds: string[], startsAt: string, releaseAt: string | null): Body {
    return {
      tableSeatIds,
      startsAt,
      releaseAt,
      guestName: 'คุณเอ',
      guestPhone: PHONE,
      headcount: 4,
      note: 'ขอโต๊ะริมหน้าต่าง',
    };
  }

  function wholeBarBody(startsAt: string, endsAt: string): Body {
    return { startsAt, endsAt, guestName: 'งานวันเกิด', guestPhone: null, headcount: 30, note: null };
  }

  async function createSeatBooking(body: Body): Promise<Body> {
    return (await asStaff('post', '/reservations').send(body).expect(201)).body.data as Body;
  }

  async function createWholeBar(startsAt: string, endsAt: string): Promise<Body> {
    return (await asOwner('post', '/reservations/whole-bar').send(wholeBarBody(startsAt, endsAt)).expect(201)).body
      .data as Body;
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

  async function seatId(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${label} missing`);
    return id;
  }

  async function reservationCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM reservation`);
    return Number(rows[0]?.count);
  }

  async function setStatus(id: string, status: string): Promise<void> {
    await dataSource.query(`UPDATE reservation SET status = $2 WHERE id = $1`, [id, status]);
  }

  async function rowOf(id: string): Promise<Body> {
    const rows: Body[] = await dataSource.query(
      `SELECT status, scope, to_json(starts_at) #>> '{}' AS starts_at FROM reservation WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error('reservation missing');
    return { ...row, starts_at: new Date(row.starts_at as string).toISOString() };
  }

  async function purgeAt(id: string): Promise<string | null> {
    const rows: Array<{ phone_purge_at: Date | null }> = await dataSource.query(
      `SELECT phone_purge_at FROM reservation WHERE id = $1`,
      [id],
    );
    const value = rows[0]?.phone_purge_at ?? null;
    return value === null ? null : new Date(value).toISOString();
  }

  async function startsAtOf(id: string): Promise<string> {
    const rows: Array<{ starts_at: Date }> = await dataSource.query(`SELECT starts_at FROM reservation WHERE id = $1`, [
      id,
    ]);
    return new Date(rows[0]?.starts_at ?? 0).toISOString();
  }

  async function releaseAtOf(id: string): Promise<string | null> {
    const rows: Array<{ release_at: Date | null }> = await dataSource.query(
      `SELECT release_at FROM reservation WHERE id = $1`,
      [id],
    );
    const value = rows[0]?.release_at ?? null;
    return value === null ? null : new Date(value).toISOString();
  }
});
