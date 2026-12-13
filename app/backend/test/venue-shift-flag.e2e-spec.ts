import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

type Method = 'get' | 'patch';

// BRIEF-130 AC 1 (P-1): shiftCloseEnabled is read-only on GET /venue; seed:venue turns it on.
describe('Venue shift-close flag on GET /venue (e2e, BRIEF-130 AC 1)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;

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
    await seedVenue(dataSource);
  });

  it('reads true after seed:venue', async () => {
    const response = await call('get', '/venue').expect(200);
    expect(response.body.data.shiftCloseEnabled).toBe(true);
  });

  it('follows the venue row: false after the flag is turned off in SQL', async () => {
    await dataSource.query(`UPDATE venue SET shift_close_enabled = false`);
    const response = await call('get', '/venue').expect(200);
    expect(response.body.data.shiftCloseEnabled).toBe(false);
  });

  it('is not writable through PATCH /venue/settings: 400 and the value is unchanged', async () => {
    await dataSource.query(`UPDATE venue SET shift_close_enabled = false`);
    const refused = await call('patch', '/venue/settings').send({ shiftCloseEnabled: true }).expect(400);
    expect(refused.body.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(refused.body.message)).toContain('ต้องระบุอย่างน้อยหนึ่งค่า');

    const after = await call('get', '/venue').expect(200);
    expect(after.body.data.shiftCloseEnabled).toBe(false);
    const rows: Array<{ shift_close_enabled: boolean }> = await dataSource.query(
      `SELECT shift_close_enabled FROM venue`,
    );
    expect(rows).toEqual([{ shift_close_enabled: false }]);
  });

  function call(method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${ownerToken}` });
  }
});
