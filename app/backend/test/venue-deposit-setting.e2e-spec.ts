import './set-auth-env.js';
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

type Body = Record<string, unknown>;
type Method = 'get' | 'put' | 'patch';

describe('Venue deposit per head on GET /venue (e2e, BRIEF-129 AC 1, DR-063)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let staffToken: string;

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
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  it('returns null to owner and staff while the owner has not set it', async () => {
    for (const token of [ownerToken, staffToken]) {
      const response = await call(token, 'get', '/venue').expect(200);
      expect(response.body.data).toHaveProperty('depositPerHead', null);
    }
  });

  it('follows the owner profile save, and PATCH /venue/settings never writes it', async () => {
    await call(ownerToken, 'put', '/venue-profile').send(profileBody('100.00')).expect(200);
    for (const token of [ownerToken, staffToken]) {
      const response = await call(token, 'get', '/venue').expect(200);
      expect(response.body.data.depositPerHead).toBe('100.00');
    }

    const refused = await call(ownerToken, 'patch', '/venue/settings').send({ depositPerHead: '50.00' }).expect(400);
    expect(refused.body.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(refused.body.message)).toContain('ต้องระบุอย่างน้อยหนึ่งค่า');

    const after = await call(staffToken, 'get', '/venue').expect(200);
    expect(after.body.data.depositPerHead).toBe('100.00');
    const rows: Array<{ deposit_per_head: string | null }> = await dataSource.query(`SELECT deposit_per_head FROM venue`);
    expect(rows).toEqual([{ deposit_per_head: '100.00' }]);
  });

  function call(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  /** The whole profile form, as venue-booking-setting.e2e-spec.ts profileBody, with no cover. */
  function profileBody(depositPerHead: string | null): Body {
    const day = { open: '18:00', close: '02:00', closed: false };
    return {
      name: 'Bar Test',
      tagline: 'ค็อกเทลกับดนตรีสด',
      aboutText: 'บาร์เล็ก ๆ ริมถนน',
      coverPhotoKey: null,
      address: '1 ถนนทดสอบ กรุงเทพฯ',
      mapUrl: 'https://maps.example.com/bar',
      phone: '081-234-5678',
      lineOaUrl: 'https://line.me/R/ti/p/@bar',
      email: 'hello@bar.test',
      socials: { instagram: 'https://instagram.com/bar' },
      hours: { mon: { ...day, closed: true }, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
      gettingHereNote: 'ใกล้ BTS',
      privacyNotice: 'เราเก็บเบอร์โทรเพื่อยืนยันการจองเท่านั้น',
      depositPerHead,
      bookingShowBeforeMin: 60,
      bookingHorizonMonths: 4,
    };
  }
});
