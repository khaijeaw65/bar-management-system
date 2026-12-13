import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { FakeStorage } from './fake-storage.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const CACHE_HEADER = 'public, max-age=60';
const STAFF_ONLY_KEYS = ['depositPerHead', 'bookingShowBeforeMin', 'coverPhotoKey', 'photoKey', 'createdBy', 'updatedBy', 'deletedBy'];

type Body = Record<string, unknown>;

function dayAhead(days: number): number {
  const today = new Date();
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) + days * DAY_MS;
}

function at(day: number, hourUtc: number): string {
  return new Date(day + hourUtc * HOUR_MS).toISOString();
}

/** The venue's business month (Asia/Bangkok, 06:00 cut-off: UTC + 7 h − 6 h) shifted by `offset` months. */
function businessMonth(offset: number): { year: number; month: number; label: string } {
  const now = new Date(Date.now() + HOUR_MS);
  const index = now.getUTCFullYear() * 12 + now.getUTCMonth() + offset;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month, label: `${year}-${String(month).padStart(2, '0')}` };
}

/** Every key in a JSON body, at any depth. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]);
}

describe('Events public API (e2e, BRIEF-093 AC 11-13)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;
  const storage = new FakeStorage();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(storage)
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
    storage.objects.clear();
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    accessToken = (await staffSession(app, await insertStaff(dataSource, 'Owner'))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  it('AC 11: GET /public/venue returns the public profile with photo URLs and the cache header, no staff fields', async () => {
    const body = profileBody(await uploadedKey());
    await staff('put', '/venue-profile').send(body).expect(200);
    const first = (await staff('post', '/venue-profile/photos').send({ key: await uploadedKey() }).expect(201)).body.data;
    const second = (await staff('post', '/venue-profile/photos').send({ key: await uploadedKey() }).expect(201)).body.data;

    const response = await request(app.getHttpServer()).get('/api/public/venue').expect(200);
    expect(response.headers['cache-control']).toBe(CACHE_HEADER);
    expect(response.body.data).toEqual({
      name: body.name,
      tagline: body.tagline,
      aboutText: body.aboutText,
      coverPhotoUrl: expect.stringMatching(/venue\/cover\//),
      address: body.address,
      mapUrl: body.mapUrl,
      phone: body.phone,
      lineOaUrl: body.lineOaUrl,
      email: body.email,
      socials: body.socials,
      hours: body.hours,
      gettingHereNote: body.gettingHereNote,
      privacyNotice: body.privacyNotice,
      photos: [
        { id: first.id, url: expect.stringMatching(/^https:\/\/fake-s3\.test\/bar-test\/venue\/gallery\//) },
        { id: second.id, url: expect.stringMatching(/^https:\/\/fake-s3\.test\/bar-test\/venue\/gallery\//) },
      ],
      bookingHorizonMonths: 4,
    });
    expect(keysOf(response.body.data).filter((key) => STAFF_ONLY_KEYS.includes(key))).toEqual([]);
  });

  it('AC 12: GET /public/events lists only future published ticketed / open events, oldest first', async () => {
    const soon = dayAhead(10);
    const later = dayAhead(20);
    const ticketed = await createEvent({ kind: 'ticketed', title: 'Ticket night', startsAt: at(later, 13), endsAt: at(later, 17) });
    const open = await createEvent({ kind: 'open', title: 'Open night', startsAt: at(soon, 13), endsAt: at(soon, 17) });
    await createEvent({ kind: 'open', title: 'Draft night', startsAt: at(soon, 13), endsAt: at(soon, 17) });
    const ended = await createEvent({ kind: 'open', title: 'Ended night', startsAt: at(dayAhead(-3), 13), endsAt: at(dayAhead(-3), 17) });
    for (const id of [ticketed, open, ended]) await staff('post', `/events/${id}/publish`).expect(200);
    await dataSource.query(
      `INSERT INTO event (kind, title, starts_at, ends_at, status) VALUES ('private', 'Private party', $1, $2, 'published')`,
      [at(soon, 13), at(soon, 17)],
    );

    const response = await request(app.getHttpServer()).get('/api/public/events').expect(200);
    expect(response.headers['cache-control']).toBe(CACHE_HEADER);
    expect(response.body.data).toEqual([
      {
        id: open,
        kind: 'open',
        categoryName: 'Live',
        title: 'Open night',
        posterUrl: null,
        description: 'คืนดนตรี',
        startsAt: at(soon, 13),
        endsAt: at(soon, 17),
        performer: 'Trio',
        sale: null,
      },
      expect.objectContaining({ id: ticketed, kind: 'ticketed', title: 'Ticket night' }),
    ]);
    expect(keysOf(response.body.data)).not.toContain('performerFee');
  });

  it('AC 13: GET /public/whole-bar-availability lists closed business dates inside the horizon', async () => {
    const target = businessMonth(2);
    const dayOf = (date: number): number => Date.UTC(target.year, target.month - 1, date);
    for (const [date, status] of [[20, 'booked'], [10, 'arrived'], [15, 'cancelled']] as const) {
      await dataSource.query(
        `INSERT INTO reservation (scope, source, starts_at, ends_at, guest_name, headcount, status)
         VALUES ('whole_bar', 'staff', $1, $2, 'งานเลี้ยง', 30, $3)`,
        [at(dayOf(date), 13), at(dayOf(date), 19), status],
      );
    }

    const ok = await availability(target.label).expect(200);
    expect(ok.headers['cache-control']).toBe(CACHE_HEADER);
    expect(ok.body.data).toEqual({ month: target.label, closedDates: [`${target.label}-10`, `${target.label}-20`] });
    expect(Object.keys(ok.body.data).sort()).toEqual(['closedDates', 'month']);

    await availability(businessMonth(0).label).expect(200);
    const past = await availability(businessMonth(-1).label).expect(400);
    expect(past.body.code).toBe('VALIDATION_ERROR');
    expect(String(past.headers['cache-control'])).not.toContain('public');
    const bad = await availability('2026-13').expect(400);
    expect(bad.body.code).toBe('VALIDATION_ERROR');
    const beyond = await availability(businessMonth(7).label).expect(409);
    expect(beyond.body.code).toBe('RESERVATION_NOT_OPEN');
    expect(beyond.body.data).toEqual({ reason: 'beyond_horizon' });
  });

  function staff(method: 'get' | 'post' | 'put', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${accessToken}` });
  }

  function availability(month: string): request.Test {
    return request(app.getHttpServer()).get(`/api/public/whole-bar-availability?month=${month}`);
  }

  async function createEvent(fields: Body): Promise<string> {
    const categories: Array<{ id: string }> = await dataSource.query(`SELECT id FROM event_category WHERE name = 'Live'`);
    const response = await staff('post', '/events')
      .send({
        categoryId: categories[0]?.id,
        posterKey: null,
        description: 'คืนดนตรี',
        performer: 'Trio',
        performerFee: '2500.00',
        ...fields,
      })
      .expect(201);
    return response.body.data.id as string;
  }

  async function uploadedKey(): Promise<string> {
    const issued = await staff('post', '/venue-profile/image-upload-url').send({ contentType: 'image/jpeg' }).expect(200);
    const key = issued.body.data.key as string;
    storage.upload(key, 2048, 'image/jpeg');
    return key;
  }

  function profileBody(coverPhotoKey: string): Body {
    const day = { open: '18:00', close: '01:00', closed: false };
    return {
      name: 'Bar Public',
      tagline: 'บาร์ดนตรีสด',
      aboutText: 'เปิดทุกคืน',
      coverPhotoKey,
      address: '2 ถนนทดสอบ',
      mapUrl: 'https://maps.example.com/public',
      phone: '02-123-4567',
      lineOaUrl: 'https://line.me/R/ti/p/@public',
      email: 'hi@bar.test',
      socials: { instagram: 'https://instagram.com/bar', facebook: 'https://facebook.com/bar' },
      hours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: { ...day, closed: true } },
      gettingHereNote: 'จอดรถหน้าร้าน',
      privacyNotice: 'ข้อมูลใช้เพื่อการจองเท่านั้น',
      depositPerHead: '150.00',
      bookingShowBeforeMin: 45,
      bookingHorizonMonths: 4,
    };
  }
});
