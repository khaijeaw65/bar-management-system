import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, httpPort, insertStaff, staffSession } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

type Body = Record<string, unknown>;

function bangkokDay(days: number): string {
  return new Date(Date.now() + BANGKOK_OFFSET_MS + days * DAY_MS).toISOString().slice(0, 10);
}

function local(days: number, hhmm: string): string {
  return new Date(`${bangkokDay(days)}T${hhmm}:00+07:00`).toISOString();
}

describe('Booking arrive (e2e, BRIEF-100 AC 10-12)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let staffToken: string;
  let staffId: string;
  const sockets: Socket[] = [];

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
    staffId = await insertStaff(dataSource, 'Staff', 'พนักงาน');
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
  });

  afterEach(() => {
    for (const socket of sockets) socket.close();
    sockets.length = 0;
  });

  describe('AC 10: guest arrived', () => {
    it('opens a visit on the chosen booked seat with the guest name and marks the booking arrived', async () => {
      const t5 = await seatId('T5');
      const booking = await createSeatBooking([await seatId('T4'), t5]);
      const socket = await connectStaff(httpPort(app), ownerToken);
      sockets.push(socket);
      const opened = once(socket, 'visit.opened');

      const arrived = await asStaff('post', `/reservations/${booking.id as string}/arrive`)
        .send({ tableSeatId: t5 })
        .expect(200);
      const visitId = arrived.body.data.visitId as string;
      expect(arrived.body.data).toMatchObject({
        visitId: expect.any(String),
        headcount: 4,
        reservation: { id: booking.id, status: 'arrived', visitId },
      });

      expect(await visitsOn(t5)).toEqual([
        { id: visitId, guest_label: 'คุณเอ', opened_via: 'pos', opened_by: staffId, state: 'open' },
      ]);
      expect(await reservationRow(booking.id as string)).toEqual({ status: 'arrived', visit_id: visitId });
      await opened;
    });
  });

  describe('AC 11: arrive refused', () => {
    it('refuses a seat outside the booking, a busy seat and a booking that is not booked', async () => {
      const t6 = await seatId('T6');
      const booking = await createSeatBooking([await seatId('T4'), t6]);
      const walkIn = await asOwner('post', '/visits').send({ tableSeatId: t6 }).expect(201);

      const outside = await asStaff('post', `/reservations/${booking.id as string}/arrive`)
        .send({ tableSeatId: await seatId('T1') })
        .expect(400);
      expect(outside.body.code).toBe('VALIDATION_ERROR');

      const busy = await asStaff('post', `/reservations/${booking.id as string}/arrive`)
        .send({ tableSeatId: t6 })
        .expect(409);
      expect(busy.body.code).toBe('SEAT_IN_USE');
      expect(await reservationRow(booking.id as string)).toEqual({ status: 'booked', visit_id: null });
      expect((await visitsOn(t6)).map((visit) => visit.id)).toEqual([walkIn.body.data.visit.id]);

      const cancelled = await createSeatBooking([await seatId('T4')]);
      await asStaff('post', `/reservations/${cancelled.id as string}/cancel`).expect(200);
      const notOpen = await asStaff('post', `/reservations/${cancelled.id as string}/arrive`)
        .send({ tableSeatId: await seatId('T4') })
        .expect(409);
      expect(notOpen.body).toMatchObject({ code: 'RESERVATION_NOT_OPEN', data: { reason: 'not_pending' } });
    });
  });

  describe('AC 11b: a booked seat deactivated since', () => {
    it('refuses with 400 and opens nothing', async () => {
      const t4 = await seatId('T4');
      const booking = await createSeatBooking([t4]);
      await dataSource.query(`UPDATE table_seat SET is_active = false WHERE id = $1`, [t4]);

      const refused = await asStaff('post', `/reservations/${booking.id as string}/arrive`)
        .send({ tableSeatId: t4 })
        .expect(400);
      expect(refused.body.code).toBe('VALIDATION_ERROR');
      expect(await visitsOn(t4)).toEqual([]);
    });
  });

  describe('AC 12: whole bar arrives', () => {
    it('opens a visit on any active seat', async () => {
      const wholeBar = await asOwner('post', '/reservations/whole-bar')
        .send({
          startsAt: local(1, '19:00'),
          endsAt: local(2, '02:00'),
          guestName: 'งานวันเกิด',
          guestPhone: null,
          headcount: 30,
          note: null,
        })
        .expect(201);
      const c1 = await seatId('C1');

      const arrived = await asStaff('post', `/reservations/${wholeBar.body.data.id as string}/arrive`)
        .send({ tableSeatId: c1 })
        .expect(200);
      expect(arrived.body.data).toMatchObject({ headcount: 30, reservation: { status: 'arrived' } });
      expect((await visitsOn(c1)).map((visit) => [visit.id, visit.guest_label])).toEqual([
        [arrived.body.data.visitId, 'งานวันเกิด'],
      ]);
    });
  });

  function as(token: string, method: 'get' | 'post', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  function asOwner(method: 'get' | 'post', path: string): request.Test {
    return as(ownerToken, method, path);
  }

  function asStaff(method: 'get' | 'post', path: string): request.Test {
    return as(staffToken, method, path);
  }

  async function createSeatBooking(tableSeatIds: string[]): Promise<Body> {
    const created = await asStaff('post', '/reservations')
      .send({
        tableSeatIds,
        startsAt: local(1, '20:00'),
        releaseAt: local(1, '21:00'),
        guestName: 'คุณเอ',
        guestPhone: '081-234-5678',
        headcount: 4,
        note: null,
      })
      .expect(201);
    return created.body.data as Body;
  }

  async function seatId(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM table_seat WHERE label = $1`, [label]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${label} missing`);
    return id;
  }

  async function visitsOn(tableSeatId: string): Promise<Body[]> {
    return dataSource.query(
      `SELECT id, guest_label, opened_via, opened_by, state FROM visit WHERE table_seat_id = $1 ORDER BY opened_at`,
      [tableSeatId],
    );
  }

  async function reservationRow(id: string): Promise<Body | undefined> {
    const rows: Body[] = await dataSource.query(`SELECT status, visit_id FROM reservation WHERE id = $1`, [id]);
    return rows[0];
  }
});

function connectStaff(port: number, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(`http://127.0.0.1:${port}/staff`, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 4_000,
      auth: { token },
      extraHeaders: { origin: 'http://localhost:3000' },
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (error) => {
      socket.close();
      reject(error);
    });
  });
}

function once(socket: Socket, event: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 4_000);
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}
