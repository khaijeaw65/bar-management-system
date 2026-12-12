import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { FakeStorage } from './fake-storage.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const SET_MISMATCH = 'รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่';
const ORDER = '/venue-profile/photos/order';

type Photo = { id: string; url: string | null; sortOrder: number };

describe('Venue gallery order (e2e, BRIEF-112 AC 1-6, DR-055)', () => {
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
  });

  describe('AC 1, 6: reorder, then add', () => {
    it('saves the new order, both GETs follow it, a new photo goes last', async () => {
      const [a, b, c] = await addPhotos(3);

      const reordered = await call('put', ORDER).send({ ids: [c, a, b] }).expect(200);
      expect((reordered.body.data as Photo[]).map((photo) => [photo.id, photo.sortOrder])).toEqual([
        [c, 0],
        [a, 1],
        [b, 2],
      ]);
      expect(await staffOrder()).toEqual([c, a, b]);
      expect(await publicOrder()).toEqual([c, a, b]);

      const [d] = await addPhotos(1);
      expect(await staffOrder()).toEqual([c, a, b, d]);
    });
  });

  describe('AC 2: refused bodies', () => {
    it('answers 400 for each bad body and keeps the order', async () => {
      const [a, b, c, removed] = await addPhotos(4);
      await call('delete', `/venue-profile/photos/${removed}`).expect(200);

      const setMismatches = [[a, b], [a, b, c, randomUUID()], [a, a, b], [a, b, c, removed], [a, b, removed]];
      for (const ids of setMismatches) {
        const response = await call('put', ORDER).send({ ids });
        expect([ids, response.status, response.body.code, response.body.message]).toEqual([ids, 400, 'VALIDATION_ERROR', SET_MISMATCH]);
      }

      const badShapes: unknown[] = [{}, { ids: Array.from({ length: 9 }, () => randomUUID()) }, { ids: ['not-a-uuid'] }, { ids: [a, b, c], extra: 1 }];
      for (const body of badShapes) {
        const response = await call('put', ORDER).send(body as object);
        expect([body, response.status, response.body.code]).toEqual([body, 400, 'VALIDATION_ERROR']);
      }
      const tooMany = await call('put', ORDER).send({ ids: Array.from({ length: 9 }, () => randomUUID()) });
      expect(tooMany.body.message).toContain('ใส่รูปได้ไม่เกิน 8 รูป');

      expect(await staffOrder()).toEqual([a, b, c]);
    });
  });

  describe('AC 3: empty gallery', () => {
    it('accepts an empty list', async () => {
      const response = await call('put', ORDER).send({ ids: [] }).expect(200);
      expect(response.body.data).toEqual([]);
    });
  });

  describe('AC 4: permissions', () => {
    it('refuses Staff with 403 and no session with 401', async () => {
      const staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff', 'พนักงาน'))).accessToken;
      const staff = await request(app.getHttpServer())
        .put(`/api${ORDER}`)
        .set({ Authorization: `Bearer ${staffToken}` })
        .send({ ids: [] });
      expect([staff.status, staff.body.code]).toEqual([403, 'FORBIDDEN']);
      const anonymous = await request(app.getHttpServer()).put(`/api${ORDER}`).send({ ids: [] });
      expect(anonymous.status).toBe(401);
    });
  });

  describe('AC 5: reorder races an add', () => {
    it('never fails with 500 and leaves distinct sort orders', async () => {
      const [a, b, c] = await addPhotos(3);
      const key = await uploadedKey();

      const [put, post] = await Promise.all([
        call('put', ORDER).send({ ids: [c, a, b] }),
        call('post', '/venue-profile/photos').send({ key }),
      ]);
      expect(post.status).toBe(201);
      expect([200, 400]).toContain(put.status);
      const d = post.body.data.id as string;

      const photos = await staffPhotos();
      expect(new Set(photos.map((photo) => photo.sortOrder)).size).toBe(photos.length);
      expect(photos.map((photo) => photo.id)).toEqual(put.status === 200 ? [c, a, b, d] : [a, b, c, d]);
    });
  });

  describe('AC 5b: reorder races a remove', () => {
    it('never fails with 500 and never brings the removed photo back', async () => {
      const [a, b, c] = await addPhotos(3);

      const [put, removal] = await Promise.all([
        call('put', ORDER).send({ ids: [c, a, b] }),
        call('delete', `/venue-profile/photos/${b}`),
      ]);
      expect(removal.status).toBe(200);
      expect([200, 400]).toContain(put.status);
      expect(await staffOrder()).not.toContain(b);
      const active: Array<{ id: string }> = await dataSource.query(`SELECT id FROM venue_photo WHERE deleted_at IS NULL`);
      expect(active.map((row) => row.id)).not.toContain(b);
    });
  });

  function call(method: 'get' | 'post' | 'put' | 'delete', path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${accessToken}` });
  }

  async function uploadedKey(): Promise<string> {
    const issued = await call('post', '/venue-profile/image-upload-url').send({ contentType: 'image/jpeg' }).expect(200);
    const key = issued.body.data.key as string;
    storage.upload(key, 1024, 'image/jpeg');
    return key;
  }

  async function addPhotos(count: number): Promise<string[]> {
    const ids: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const added = await call('post', '/venue-profile/photos').send({ key: await uploadedKey() }).expect(201);
      ids.push(added.body.data.id as string);
    }
    return ids;
  }

  async function staffPhotos(): Promise<Photo[]> {
    return (await call('get', '/venue-profile').expect(200)).body.data.photos as Photo[];
  }

  async function staffOrder(): Promise<string[]> {
    return (await staffPhotos()).map((photo) => photo.id);
  }

  async function publicOrder(): Promise<string[]> {
    const response = await request(app.getHttpServer()).get('/api/public/venue').expect(200);
    return (response.body.data.photos as Photo[]).map((photo) => photo.id);
  }
});
