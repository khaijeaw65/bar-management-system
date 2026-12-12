import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { FakeStorage } from './fake-storage.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

type Body = Record<string, unknown>;

/** Midnight UTC `days` from today, so event times never rot into the past. */
function dayAhead(days: number): number {
  const today = new Date();
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) + days * DAY_MS;
}

function at(day: number, hourUtc: number): string {
  return new Date(day + hourUtc * HOUR_MS).toISOString();
}

describe('Events CMS API (e2e, BRIEF-093 AC 3-10, 14)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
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
    ownerId = await insertStaff(dataSource, 'Owner');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  describe('AC 3: event categories', () => {
    it('creates, renames, deactivates, reuses an inactive name, refuses an active one, lists all', async () => {
      const created = await call('post', '/event-categories').send({ name: 'Acoustic' }).expect(201);
      expect(created.body.data).toEqual({ id: expect.any(String), name: 'Acoustic', sortOrder: 5, isActive: true });
      const id = created.body.data.id as string;

      const renamed = await call('patch', `/event-categories/${id}`).send({ name: ' acoustic night ' }).expect(200);
      expect(renamed.body.data).toMatchObject({ id, name: 'acoustic night', isActive: true });
      const deactivated = await call('patch', `/event-categories/${id}`).send({ isActive: false }).expect(200);
      expect(deactivated.body.data).toMatchObject({ id, isActive: false });

      const reused = await call('post', '/event-categories').send({ name: 'ACOUSTIC NIGHT' }).expect(201);
      expect(reused.body.data).toMatchObject({ name: 'ACOUSTIC NIGHT', sortOrder: 6, isActive: true });
      const taken = await call('post', '/event-categories').send({ name: 'live' }).expect(409);
      expect(taken.body.code).toBe('EVENT_CATEGORY_NAME_TAKEN');
      const reactivated = await call('patch', `/event-categories/${id}`).send({ isActive: true }).expect(409);
      expect(reactivated.body.code).toBe('EVENT_CATEGORY_NAME_TAKEN');

      const list = await call('get', '/event-categories').expect(200);
      expect(list.body.data.map((row: Body) => [row.name, row.sortOrder, row.isActive])).toEqual([
        ['Live', 1, true],
        ['DJ', 2, true],
        ['ธีมไนท์', 3, true],
        ['ดูบอล', 4, true],
        ['acoustic night', 5, false],
        ['ACOUSTIC NIGHT', 6, true],
      ]);
    });
  });

  describe('AC 4: create an event', () => {
    it('creates a draft open event and replays it by Idempotency-Key', async () => {
      const key = randomUUID();
      const body = await openEventBody();
      const created = await call('post', '/events').set('Idempotency-Key', key).send(body).expect(201);
      expect(created.body.data).toMatchObject({
        id: expect.any(String),
        kind: 'open',
        categoryId: body.categoryId,
        categoryName: 'DJ',
        title: 'DJ Night',
        posterKey: null,
        posterUrl: null,
        description: 'คืนแดนซ์',
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        performer: 'DJ A',
        performerFee: '3000.00',
        status: 'draft',
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });

      const replay = await call('post', '/events').set('Idempotency-Key', key).send(body).expect(201);
      expect(replay.body.data).toEqual(created.body.data);
      expect(await eventCount()).toBe(1);

      const reused = await call('post', '/events').set('Idempotency-Key', key).send({ ...body, title: 'Other' }).expect(409);
      expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await eventCount()).toBe(1);
    });
  });

  describe('AC 5: event validation', () => {
    it('refuses each invalid body with 400 and writes nothing', async () => {
      const other = await createEvent(await openEventBody());
      const base = await openEventBody();
      const inactive = await call('post', '/event-categories').send({ name: 'Old night' }).expect(201);
      await call('patch', `/event-categories/${inactive.body.data.id}`).send({ isActive: false }).expect(200);
      const invalid: Body[] = [
        { ...base, endsAt: base.startsAt },
        { ...base, kind: 'private' },
        { ...base, categoryId: inactive.body.data.id },
        { ...base, categoryId: randomUUID() },
        { ...base, title: '  ' },
        { ...base, performerFee: '-1' },
        { ...base, posterKey: `events/${other.id as string}/x.jpg` },
      ];
      const before = await eventCount();
      for (const body of invalid) {
        const response = await call('post', '/events').send(body).expect(400);
        expect(response.body.code).toBe('VALIDATION_ERROR');
      }
      expect(await eventCount()).toBe(before);
    });
  });

  describe('AC 6: publish', () => {
    it('publishes a draft once, keeps it published on PATCH, refuses a kind change', async () => {
      const body = await openEventBody();
      const event = await createEvent(body);
      const published = await call('post', `/events/${event.id as string}/publish`).expect(200);
      expect(published.body.data.status).toBe('published');
      const again = await call('post', `/events/${event.id as string}/publish`).expect(200);
      expect(again.body.data).toEqual(published.body.data);

      const patched = await call('patch', `/events/${event.id as string}`).send({ ...body, title: 'DJ Night 2' }).expect(200);
      expect(patched.body.data).toMatchObject({ title: 'DJ Night 2', status: 'published' });
      const kindChange = await call('patch', `/events/${event.id as string}`)
        .send({ ...body, title: 'DJ Night 2', kind: 'ticketed' })
        .expect(409);
      expect(kindChange.body.code).toBe('INVALID_STATE_TRANSITION');
    });
  });

  describe('AC 7: whole-bar booking conflict (PS4)', () => {
    it('blocks a ticketed event overlapping a booked whole-bar night, allows an open one', async () => {
      const day = dayAhead(60);
      const reservation: Array<{ id: string }> = await dataSource.query(
        `INSERT INTO reservation (scope, source, starts_at, ends_at, guest_name, headcount, status)
         VALUES ('whole_bar', 'staff', $1, $2, 'งานวันเกิด', 30, 'booked') RETURNING id`,
        [at(day, 12), at(day, 19)],
      );
      const ticketed = (await openEventBody()) as Body;
      ticketed.kind = 'ticketed';

      const nextDay = await call('post', '/events')
        .send({ ...ticketed, startsAt: at(day + DAY_MS, 13), endsAt: at(day + DAY_MS, 16) })
        .expect(201);
      const conflict = await call('post', '/events')
        .send({ ...ticketed, startsAt: at(day, 13), endsAt: at(day, 16) })
        .expect(409);
      expect(conflict.body.code).toBe('RESERVATION_CONFLICT');
      await call('post', '/events').send({ ...ticketed, kind: 'open', startsAt: at(day, 13), endsAt: at(day, 16) }).expect(201);

      const draftId = nextDay.body.data.id as string;
      const moved = await call('patch', `/events/${draftId}`)
        .send({ ...ticketed, startsAt: at(day, 13), endsAt: at(day, 16) })
        .expect(409);
      expect(moved.body.code).toBe('RESERVATION_CONFLICT');

      await dataSource.query(`UPDATE reservation SET status = 'cancelled' WHERE id = $1`, [reservation[0]?.id]);
      await call('patch', `/events/${draftId}`).send({ ...ticketed, startsAt: at(day, 13), endsAt: at(day, 16) }).expect(200);
      await call('post', `/events/${draftId}/publish`).expect(200);
    });
  });

  describe('AC 8: upload URL', () => {
    it('presigns a tmp/ slot', async () => {
      const response = await call('post', '/venue-profile/image-upload-url').send({ contentType: 'image/jpeg' }).expect(200);
      expect(response.body.data).toMatchObject({ url: expect.any(String), fields: expect.any(Object), key: expect.stringMatching(/^tmp\//) });
    });
  });

  describe('AC 9: venue profile', () => {
    it('saves the whole form, copies the cover out of tmp/, writes the booking settings', async () => {
      const coverKey = await uploadedKey();
      const put = await call('put', '/venue-profile').send(profileBody(coverKey)).expect(200);
      expect(put.body.data.coverPhotoKey).toMatch(/^venue\/cover\//);
      expect(put.body.data).toMatchObject({
        name: 'Bar Test',
        hours: profileBody(coverKey).hours,
        socials: { instagram: 'https://instagram.com/bar' },
        depositPerHead: '100.00',
        bookingShowBeforeMin: 90,
        bookingHorizonMonths: 4,
        photos: [],
      });
      const got = await call('get', '/venue-profile').expect(200);
      expect(got.body.data).toEqual(put.body.data);
      const venues: Array<Record<string, unknown>> = await dataSource.query(
        `SELECT booking_horizon_months, booking_show_before_min, deposit_per_head FROM venue`,
      );
      expect(venues).toEqual([{ booking_horizon_months: 4, booking_show_before_min: 90, deposit_per_head: '100.00' }]);

      const missing = await call('put', '/venue-profile').send(profileBody(`tmp/${randomUUID()}.jpg`)).expect(400);
      expect(missing.body.code).toBe('VALIDATION_ERROR');
      const foreign = await call('put', '/venue-profile').send(profileBody('venue/cover/other.jpg')).expect(400);
      expect(foreign.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('AC 10: gallery photos', () => {
    it('adds up to 8, refuses a 9th, soft-deletes, then adds at the end', async () => {
      const keys: string[] = [];
      for (let index = 0; index < 9; index += 1) keys.push(await uploadedKey());

      const idempotencyKey = randomUUID();
      const first = await call('post', '/venue-profile/photos').set('Idempotency-Key', idempotencyKey).send({ key: keys[0] }).expect(201);
      expect(first.body.data).toEqual({ id: expect.any(String), url: expect.any(String), sortOrder: 1 });
      const replay = await call('post', '/venue-profile/photos').set('Idempotency-Key', idempotencyKey).send({ key: keys[0] }).expect(201);
      expect(replay.body.data).toEqual(first.body.data);
      expect(await activePhotoCount()).toBe(1);

      for (let index = 1; index < 8; index += 1) {
        const added = await call('post', '/venue-profile/photos').send({ key: keys[index] }).expect(201);
        expect(added.body.data.sortOrder).toBe(index + 1);
      }
      const ninth = await call('post', '/venue-profile/photos').send({ key: keys[8] }).expect(409);
      expect(ninth.body.code).toBe('VENUE_PHOTO_LIMIT');

      const firstId = first.body.data.id as string;
      const deleted = await call('delete', `/venue-profile/photos/${firstId}`).expect(200);
      expect(deleted.body.data).toEqual({ id: firstId });
      const rows: Array<{ deleted_at: Date | null; deleted_by: string | null }> = await dataSource.query(
        `SELECT deleted_at, deleted_by FROM venue_photo WHERE id = $1`,
        [firstId],
      );
      expect(rows[0]?.deleted_at).not.toBeNull();
      expect(rows[0]?.deleted_by).toBe(ownerId);
      const profile = await call('get', '/venue-profile').expect(200);
      expect(profile.body.data.photos.map((photo: Body) => photo.id)).not.toContain(firstId);
      expect(profile.body.data.photos).toHaveLength(7);

      const again = await call('post', '/venue-profile/photos').send({ key: keys[8] }).expect(201);
      expect(again.body.data.sortOrder).toBe(9);
    });
  });

  describe('AC 14: permissions and unknown ids', () => {
    it('refuses a Staff session on every staff route', async () => {
      const staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff', 'พนักงาน'))).accessToken;
      const routes: Array<['get' | 'post' | 'patch' | 'put' | 'delete', string]> = [
        ['get', '/events'],
        ['post', '/events'],
        ['patch', `/events/${UNKNOWN}`],
        ['post', `/events/${UNKNOWN}/publish`],
        ['get', '/event-categories'],
        ['post', '/event-categories'],
        ['patch', `/event-categories/${UNKNOWN}`],
        ['get', '/venue-profile'],
        ['put', '/venue-profile'],
        ['post', '/venue-profile/image-upload-url'],
        ['post', '/venue-profile/photos'],
        ['delete', `/venue-profile/photos/${UNKNOWN}`],
      ];
      for (const [method, path] of routes) {
        const response = await request(app.getHttpServer())[method](`/api${path}`)
          .set({ Authorization: `Bearer ${staffToken}` })
          .send({});
        expect([path, response.status, response.body.code]).toEqual([path, 403, 'FORBIDDEN']);
      }
    });

    it('answers 404 for an unknown event, category or photo', async () => {
      const body = await openEventBody();
      const responses = [
        await call('patch', `/events/${UNKNOWN}`).send(body),
        await call('post', `/events/${UNKNOWN}/publish`),
        await call('patch', `/event-categories/${UNKNOWN}`).send({ name: 'Nope' }),
        await call('delete', `/venue-profile/photos/${UNKNOWN}`),
      ];
      expect(responses.map((response) => [response.status, response.body.code])).toEqual([
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
        [404, 'NOT_FOUND'],
      ]);
    });
  });

  function call(method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${accessToken}` });
  }

  async function categoryId(name: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM event_category WHERE name = $1`, [name]);
    const id = rows[0]?.id;
    assert(id, `category ${name} is seeded`);
    return id;
  }

  async function openEventBody(): Promise<Body> {
    const day = dayAhead(30);
    return {
      kind: 'open',
      categoryId: await categoryId('DJ'),
      title: 'DJ Night',
      posterKey: null,
      description: 'คืนแดนซ์',
      startsAt: at(day, 14),
      endsAt: at(day, 19),
      performer: 'DJ A',
      performerFee: '3000.00',
    };
  }

  async function createEvent(body: Body): Promise<Body> {
    return (await call('post', '/events').send(body).expect(201)).body.data as Body;
  }

  async function eventCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM event`);
    return Number(rows[0]?.count);
  }

  async function activePhotoCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*) FROM venue_photo WHERE deleted_at IS NULL`);
    return Number(rows[0]?.count);
  }

  async function uploadedKey(): Promise<string> {
    const issued = await call('post', '/venue-profile/image-upload-url').send({ contentType: 'image/jpeg' }).expect(200);
    const key = issued.body.data.key as string;
    storage.upload(key, 1024, 'image/jpeg');
    return key;
  }

  function profileBody(coverPhotoKey: string | null): Body {
    const day = { open: '18:00', close: '02:00', closed: false };
    return {
      name: 'Bar Test',
      tagline: 'ค็อกเทลกับดนตรีสด',
      aboutText: 'บาร์เล็ก ๆ ริมถนน',
      coverPhotoKey,
      address: '1 ถนนทดสอบ กรุงเทพฯ',
      mapUrl: 'https://maps.example.com/bar',
      phone: '081-234-5678',
      lineOaUrl: 'https://line.me/R/ti/p/@bar',
      email: 'hello@bar.test',
      socials: { instagram: 'https://instagram.com/bar' },
      hours: { mon: { ...day, closed: true }, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
      gettingHereNote: 'ใกล้ BTS',
      privacyNotice: 'เราเก็บเบอร์โทรเพื่อยืนยันการจองเท่านั้น',
      depositPerHead: '100.00',
      bookingShowBeforeMin: 90,
      bookingHorizonMonths: 4,
    };
  }
});
