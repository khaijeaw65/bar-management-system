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
const ROUTE = '/api/public/reservation-requests';

type Body = Record<string, unknown>;
type Outcome = 'pass' | 'fail' | 'unavailable';

/** Scripted bot check (BRIEF-101 §6): `unavailable` resolves false, as the adapter does on a timeout. */
class ScriptedTurnstileVerifier implements ITurnstileVerifier {
  public next: Outcome = 'pass';
  public calls = 0;
  public lastToken: string | null = null;
  public lastIp: string | null = null;

  public async verify(token: string, ip: string): Promise<boolean> {
    this.calls += 1;
    this.lastToken = token;
    this.lastIp = ip;
    return this.next === 'pass';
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

/** The 15th of the Bangkok month `months` ahead, 20:00 Bangkok. */
function monthsAhead(months: number): string {
  const today = bangkokDay(0);
  const index = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + months;
  const label = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  return new Date(`${label}-15T20:00:00+07:00`).toISOString();
}

function plus(iso: string, ms: number): string {
  return new Date(Date.parse(iso) + ms).toISOString();
}

function phone(n: number): string {
  return `080000000${n}`;
}

function seatRequest(startsAt: string, guestPhone: string): Body {
  return {
    scope: 'seats',
    startsAt,
    guestName: 'ทดสอบ',
    guestPhone,
    headcount: 4,
    note: 'ขอโต๊ะริมหน้าต่าง',
    consent: true,
    turnstileToken: TOKEN,
  };
}

function wholeBarRequest(startsAt: string, endsAt: string, guestPhone: string): Body {
  return { ...seatRequest(startsAt, guestPhone), scope: 'whole_bar', endsAt, headcount: 40, note: null };
}

describe('Guest booking requests (e2e, BRIEF-101 AC 1-9, 12)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  const verifier = new ScriptedTurnstileVerifier();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ITurnstileVerifier)
      .useValue(verifier)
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
    verifier.next = 'pass';
    verifier.calls = 0;
    verifier.lastToken = null;
    verifier.lastIp = null;
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'Owner', 'เจ้าของ'))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  it('AC 1: a seat request lands as requested, from the guest, with consent and a purge date', async () => {
    const startsAt = local(3, '20:00');
    const response = await post(seatRequest(startsAt, phone(1))).expect(201);
    expect(Object.keys(response.body.data as Body).sort()).toEqual(['id', 'scope', 'startsAt', 'status']);
    expect(response.body.data).toEqual({ id: expect.any(String), status: 'requested', scope: 'seats', startsAt });
    expect(verifier.calls).toBe(1);
    expect(verifier.lastToken).toBe(TOKEN);
    expect(verifier.lastIp).toEqual(expect.any(String));

    const row = await rowOf(response.body.data.id as string);
    expect(row).toEqual({
      source: 'guest',
      status: 'requested',
      scope: 'seats',
      guest_name: 'ทดสอบ',
      guest_phone: phone(1),
      headcount: 4,
      note: 'ขอโต๊ะริมหน้าต่าง',
      has_consent: true,
      phone_purge_at: plus(startsAt, 30 * DAY_MS),
      created_by: null,
      seat_count: 0,
    });
  });

  it('AC 2: a whole-bar request lands as requested with its end time', async () => {
    const startsAt = local(4, '19:00');
    const endsAt = local(5, '02:00');
    const response = await post(wholeBarRequest(startsAt, endsAt, phone(2))).expect(201);
    expect(response.body.data).toEqual({ id: expect.any(String), status: 'requested', scope: 'whole_bar', startsAt });
    const row = await rowOf(response.body.data.id as string);
    expect(row).toMatchObject({ scope: 'whole_bar', status: 'requested', source: 'guest' });
  });

  it('AC 3: a failed or unavailable bot check is 403 BOT_CHECK_FAILED and writes nothing', async () => {
    for (const [index, outcome] of (['fail', 'unavailable'] as const).entries()) {
      verifier.next = outcome;
      const response = await post(seatRequest(local(3, '20:00'), phone(index + 1)));
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('BOT_CHECK_FAILED');
      expect(response.body.data).toBeNull();
    }
    expect(await reservationCount()).toBe(0);
  });

  it('AC 4: a bad body is 400 before the bot check and writes nothing', async () => {
    const valid = seatRequest(local(3, '20:00'), phone(1));
    const { consent: _consent, ...withoutConsent } = valid;
    const bodies: Body[] = [
      { ...valid, consent: false },
      withoutConsent,
      { ...valid, guestPhone: undefined },
      { ...valid, headcount: 0 },
      { ...valid, startsAt: local(-1, '20:00') },
      { ...valid, guestPhone: 'abc' },
      { ...valid, endsAt: local(3, '23:00') },
    ];
    for (const body of bodies) {
      const response = await post(body);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect(verifier.calls).toBe(0);
    expect(await reservationCount()).toBe(0);
  });

  it('AC 5: a date past the horizon is 409 RESERVATION_NOT_OPEN beyond_horizon', async () => {
    const response = await post(seatRequest(monthsAhead(7), phone(1)));
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(response.body.data).toEqual({ reason: 'beyond_horizon' });
    expect(await reservationCount()).toBe(0);
  });

  it('AC 6: a confirmed whole bar blocks seat and whole-bar requests; a requested one blocks nothing', async () => {
    await asOwner('post', '/reservations/whole-bar')
      .send({ startsAt: local(6, '18:00'), endsAt: local(6, '23:00'), guestName: 'งานวันเกิด', guestPhone: null, headcount: 30, note: null })
      .expect(201);
    await dataSource.query(
      `INSERT INTO reservation (scope, source, status, starts_at, ends_at, guest_name, guest_phone, headcount, consent_at, phone_purge_at)
       VALUES ('whole_bar', 'guest', 'requested', $1, $2, 'ทดสอบ', $3, 30, now(), $4)`,
      [local(7, '19:00'), local(7, '23:00'), phone(9), plus(local(7, '19:00'), 30 * DAY_MS)],
    );
    const before = await reservationCount();

    const seat = await post(seatRequest(local(6, '20:00'), phone(1)));
    expect(seat.status).toBe(409);
    expect(seat.body.code).toBe('RESERVATION_CONFLICT');
    expect(seat.body.data).toBeNull();

    const wholeBar = await post(wholeBarRequest(local(6, '19:00'), local(6, '22:00'), phone(2)));
    expect(wholeBar.status).toBe(409);
    expect(wholeBar.body.code).toBe('RESERVATION_CONFLICT');
    expect(wholeBar.body.data).toBeNull();
    expect(await reservationCount()).toBe(before);

    await post(seatRequest(local(7, '20:00'), phone(3))).expect(201);
    expect(await reservationCount()).toBe(before + 1);
  });

  it('AC 7: the 6th request from one IP in 10 minutes is 429 with Retry-After, before the bot check', async () => {
    for (let n = 1; n <= 5; n += 1) await post(seatRequest(local(3, '20:00'), phone(n))).expect(201);
    const limited = await post(seatRequest(local(3, '20:00'), phone(6)));
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(verifier.calls).toBe(5);
    expect(await reservationCount()).toBe(5);
  });

  it('AC 7: the 4th bot-checked request for one phone in 24 hours is 429 with Retry-After', async () => {
    for (let n = 1; n <= 3; n += 1) {
      await post(seatRequest(local(3, '20:00'), phone(1)), `198.51.100.${n}`).expect(201);
    }
    const limited = await post(seatRequest(local(3, '20:00'), phone(1)), '198.51.100.4');
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(verifier.calls).toBe(4);
    expect(await reservationCount()).toBe(3);
  });

  it('AC 8: the 121st public GET from one IP in a minute is 429 with Retry-After and no public cache header', async () => {
    for (let n = 1; n <= 120; n += 1) await request(app.getHttpServer()).get('/api/public/events').expect(200);
    const limited = await request(app.getHttpServer()).get('/api/public/events');
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(String(limited.headers['cache-control'] ?? '')).not.toContain('public');
  });

  it('AC 9: behind one proxy hop the limit counts per forwarded address', async () => {
    for (let n = 1; n <= 120; n += 1) {
      await request(app.getHttpServer()).get('/api/public/events').set('X-Forwarded-For', '203.0.113.1').expect(200);
    }
    const first = await request(app.getHttpServer()).get('/api/public/events').set('X-Forwarded-For', '203.0.113.1');
    expect(first.status).toBe(429);
    const second = await request(app.getHttpServer()).get('/api/public/events').set('X-Forwarded-For', '203.0.113.2');
    expect(second.status).toBe(200);
  });

  it('AC 12: the staff list shows a guest request as requested with no seats', async () => {
    const startsAt = local(3, '20:00');
    const created = await post(seatRequest(startsAt, phone(1))).expect(201);
    const listed = await asOwner('get', `/reservations?from=${encodeURIComponent(local(2, '12:00'))}&to=${encodeURIComponent(local(4, '12:00'))}`).expect(200);
    expect(listed.body.data).toEqual([
      expect.objectContaining({ id: created.body.data.id, source: 'guest', status: 'requested', scope: 'seats', seats: [] }),
    ]);
  });

  function post(body: Body, forwardedFor?: string): request.Test {
    const call = request(app.getHttpServer()).post(ROUTE).send(body);
    return forwardedFor ? call.set('X-Forwarded-For', forwardedFor) : call;
  }

  function asOwner(method: 'get' | 'post', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${ownerToken}` });
  }

  async function reservationCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM reservation`);
    return Number(rows[0]?.count);
  }

  async function rowOf(id: string): Promise<Body> {
    const rows: Body[] = await dataSource.query(
      `SELECT r.source, r.status, r.scope, r.guest_name, r.guest_phone, r.headcount, r.note,
              r.consent_at IS NOT NULL AS has_consent, to_json(r.phone_purge_at) #>> '{}' AS phone_purge_at, r.created_by,
              (SELECT count(*)::int FROM reservation_seat s WHERE s.reservation_id = r.id) AS seat_count
         FROM reservation r WHERE r.id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new Error('reservation missing');
    return { ...row, phone_purge_at: new Date(row.phone_purge_at as string).toISOString() };
  }
});
