import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { businessDate } from '../src/common/business-date.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const SEEDED = ['ค่าเช่า', 'ค่าแรง', 'ค่าน้ำค่าไฟ', 'ค่านักดนตรี', 'ค่าซ่อม', 'วัตถุดิบไม่นับสต็อก', 'อื่นๆ'];

type Method = 'get' | 'post';

interface RecurringResponse {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  amount: string;
  activeFrom: string;
  activeUntil: string | null;
  status: 'active' | 'upcoming' | 'ended';
}

describe('Finance recurring expenses API (e2e, BRIEF-122 AC 12-14, 16)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerToken: string;
  let staffToken: string;
  let currentMonth: string;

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
    await clearFinanceIfPresent();
    await app.close();
  });

  beforeEach(async () => {
    await clearFinanceIfPresent();
    await app.get(RedisService).client.flushdb();
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Mint', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Ploy', 'พนักงาน');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    currentMonth = businessDate(new Date(), '06:00:00').slice(0, 7);
  });

  it('AC 12: a template starts next month (upcoming) or this month (active); a past month and bad bodies are 400', async () => {
    const rent = await categoryId('ค่าเช่า');
    const next = shiftMonth(currentMonth, 1);
    const body = { categoryId: rent, name: 'ค่าเช่า', amount: '25000.00', firstMonth: next };

    const upcoming = await call(ownerToken, 'post', '/recurring-expenses', body);
    expect(upcoming.status).toBe(201);
    const created = upcoming.body.data as RecurringResponse;
    expect(created.id).toBeTypeOf('string');
    expect(created).toEqual({
      id: created.id,
      categoryId: rent,
      categoryName: 'ค่าเช่า',
      name: 'ค่าเช่า',
      amount: '25000.00',
      activeFrom: `${next}-01`,
      activeUntil: null,
      status: 'upcoming',
    });

    const active = await call(ownerToken, 'post', '/recurring-expenses', { ...body, firstMonth: currentMonth });
    expect(active.status).toBe(201);
    expect(active.body.data).toMatchObject({ activeFrom: `${currentMonth}-01`, activeUntil: null, status: 'active' });

    const system = await categoryId('วัตถุดิบไม่นับสต็อก');
    for (const rejected of [
      { ...body, firstMonth: shiftMonth(currentMonth, -1) },
      { ...body, amount: '0.00' },
      { ...body, name: '' },
      { ...body, categoryId: system },
    ]) {
      const response = await call(ownerToken, 'post', '/recurring-expenses', rejected);
      expect(response.status, JSON.stringify(rejected)).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await templateCount()).toBe(2);
  });

  it('AC 13: ending an open template stops it at the end of this month; ending it again is 400; unknown ids 404', async () => {
    const rent = await categoryId('ค่าเช่า');
    const created = await call(ownerToken, 'post', '/recurring-expenses', {
      categoryId: rent,
      name: 'ค่าเช่า',
      amount: '25000.00',
      firstMonth: currentMonth,
    });
    expect(created.status).toBe(201);
    const template = created.body.data as RecurringResponse;

    const ended = await call(ownerToken, 'post', `/recurring-expenses/${template.id}/end`);
    expect(ended.status).toBe(200);
    expect(ended.body.data).toMatchObject({
      id: template.id,
      activeUntil: lastDayOf(currentMonth),
      status: 'ended',
    });

    const again = await call(ownerToken, 'post', `/recurring-expenses/${template.id}/end`);
    expect(again.status).toBe(400);
    expect(again.body.code).toBe('VALIDATION_ERROR');

    for (const id of [UNKNOWN, 'abc']) {
      const missing = await call(ownerToken, 'post', `/recurring-expenses/${id}/end`);
      expect(missing.status, id).toBe(404);
      expect(missing.body.code).toBe('NOT_FOUND');
    }
  });

  it('AC 14: lists templates of live categories by activeFrom desc then name; filters by category and active; bad active is 400', async () => {
    const rent = await categoryId('ค่าเช่า');
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const repair = await categoryId('ค่าซ่อม');
    const shop = await insertTemplate(rent, 'ค่าเช่าร้าน', '2026-01-01', null);
    const store = await insertTemplate(rent, 'ค่าเช่าโกดัง', '2026-03-01', '2026-10-31');
    const water = await insertTemplate(utilities, 'ค่าน้ำประปา', '2026-06-01', null);
    const internet = await insertTemplate(utilities, 'ค่าอินเทอร์เน็ต', '2026-06-01', null);
    await insertTemplate(repair, 'ค่าบำรุงแอร์', '2026-02-01', null);
    await dataSource.query(`UPDATE expense_category SET deleted_at = NOW() WHERE id = $1`, [repair]);

    const all = await call(ownerToken, 'get', '/recurring-expenses');
    expect(all.status).toBe(200);
    const rows = all.body.data as RecurringResponse[];
    expect(rows.map((row) => [row.id, row.status])).toEqual([
      [water, 'active'],
      [internet, 'active'],
      [store, 'ended'],
      [shop, 'active'],
    ]);
    expect(rows[2]).toEqual({
      id: store,
      categoryId: rent,
      categoryName: 'ค่าเช่า',
      name: 'ค่าเช่าโกดัง',
      amount: '5000.00',
      activeFrom: '2026-03-01',
      activeUntil: '2026-10-31',
      status: 'ended',
    });

    const filtered = await call(ownerToken, 'get', `/recurring-expenses?categoryId=${rent}&active=true`);
    expect(filtered.status).toBe(200);
    expect((filtered.body.data as RecurringResponse[]).map((row) => row.id)).toEqual([shop]);

    const rejected = await call(ownerToken, 'get', '/recurring-expenses?active=yes');
    expect(rejected.status).toBe(400);
    expect(rejected.body.code).toBe('VALIDATION_ERROR');
  });

  it('AC 16: Manager and Staff get 403 on every recurring route', async () => {
    const rent = await categoryId('ค่าเช่า');
    const template = await insertTemplate(rent, 'ค่าเช่าร้าน', '2026-01-01', null);
    const routes: Array<[Method, string, object | undefined]> = [
      ['get', '/recurring-expenses', undefined],
      ['post', '/recurring-expenses', { categoryId: rent, name: 'ค่าเช่า', amount: '25000.00', firstMonth: currentMonth }],
      ['post', `/recurring-expenses/${template}/end`, undefined],
    ];
    for (const token of [managerToken, staffToken]) {
      for (const [method, url, body] of routes) {
        const response = await call(token, method, url, body);
        expect(response.status, `${method} ${url}`).toBe(403);
        expect(response.body.code).toBe('FORBIDDEN');
      }
    }
  });

  async function call(token: string, method: Method, url: string, body?: object): Promise<request.Response> {
    const pending = request(app.getHttpServer())[method](`/api${url}`).set({ Authorization: `Bearer ${token}` });
    if (body === undefined) return await pending;
    return await pending.send(body);
  }

  async function insertTemplate(category: string, name: string, from: string, until: string | null): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO recurring_expense (category_id, name, amount, active_from, active_until)
       VALUES ($1, $2, 5000.00, $3, $4) RETURNING id`,
      [category, name, from, until],
    );
    const id = rows[0]?.id;
    assert(id, 'template inserted');
    return id;
  }

  async function categoryId(name: string): Promise<string> {
    const [table]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass('expense_category') AS reg`);
    assert(table?.reg, 'expense_category exists (FinanceCore migrated)');
    const rows: Array<{ id: string }> = await dataSource.query(
      `SELECT id FROM expense_category WHERE name = $1 AND deleted_at IS NULL`,
      [name],
    );
    const id = rows[0]?.id;
    assert(id, `category ${name} exists`);
    return id;
  }

  async function templateCount(): Promise<number> {
    const [row]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM recurring_expense`);
    assert(row, 'count row');
    return Number(row.n);
  }

  /** The spec's own rows go before clearStaffAndVenue: they point at staff_user through created_by. */
  async function clearFinanceIfPresent(): Promise<void> {
    for (const table of ['expense', 'recurring_expense']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      if (found?.reg) await dataSource.query(`DELETE FROM ${table}`);
    }
    const [categories]: Array<{ reg: string | null }> = await dataSource.query(
      `SELECT to_regclass('expense_category') AS reg`,
    );
    if (categories?.reg) await dataSource.query(`DELETE FROM expense_category WHERE name <> ALL($1::text[])`, [SEEDED]);
    await clearStaffAndVenue(dataSource);
  }
});

/** `YYYY-MM` moved by whole months. */
function shiftMonth(month: string, by: number): string {
  const [year, monthIndex] = month.split('-').map(Number);
  assert(year !== undefined && monthIndex !== undefined, 'month is YYYY-MM');
  const moved = new Date(Date.UTC(year, monthIndex - 1 + by, 1));
  return moved.toISOString().slice(0, 7);
}

function lastDayOf(month: string): string {
  const firstOfNext = new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  return new Date(firstOfNext.getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);
}
