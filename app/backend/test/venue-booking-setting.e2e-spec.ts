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

describe('Venue booking setting on GET /venue (e2e, BRIEF-116 AC 1, DR-058)', () => {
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

  it('returns the default 60 to owner and staff', async () => {
    for (const token of [ownerToken, staffToken]) {
      const response = await call(token, 'get', '/venue').expect(200);
      expect(response.body.data.bookingShowBeforeMin).toBe(60);
    }
  });

  it('follows the owner profile save, and PATCH /venue/settings never writes it', async () => {
    await call(ownerToken, 'put', '/venue-profile').send(profileBody(45)).expect(200);
    for (const token of [ownerToken, staffToken]) {
      const response = await call(token, 'get', '/venue').expect(200);
      expect(response.body.data.bookingShowBeforeMin).toBe(45);
    }

    for (const value of [45, 30]) {
      const refused = await call(ownerToken, 'patch', '/venue/settings').send({ bookingShowBeforeMin: value }).expect(400);
      expect(refused.body.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(refused.body.message)).toContain('ต้องระบุอย่างน้อยหนึ่งค่า');
    }
    const after = await call(staffToken, 'get', '/venue').expect(200);
    expect(after.body.data.bookingShowBeforeMin).toBe(45);
    const rows: Array<{ booking_show_before_min: number }> = await dataSource.query(
      `SELECT booking_show_before_min FROM venue`,
    );
    expect(rows).toEqual([{ booking_show_before_min: 45 }]);
  });

  it('carries the field on the PATCH /venue/settings reply', async () => {
    const patched = await call(ownerToken, 'patch', '/venue/settings').send({ kitchenDisplayEnabled: true }).expect(200);
    expect(patched.body.data).toMatchObject({ kitchenDisplayEnabled: true, bookingShowBeforeMin: 60 });
  });

  function call(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  /** The whole profile form, as events-cms.e2e-spec.ts profileBody, with no cover. */
  function profileBody(bookingShowBeforeMin: number): Body {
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
      depositPerHead: '100.00',
      bookingShowBeforeMin,
      bookingHorizonMonths: 4,
    };
  }
});
