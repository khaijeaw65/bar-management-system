import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { addDays, businessDate } from '../src/common/business-date.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import {
  buildCatalog,
  buildNovember,
  insertExpense,
  insertRecurring,
  insertStockReceipt,
  insertStockRow,
  placeLine,
  type Catalog,
} from './finance-pnl-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const NO_OTHER_INCOME = { total: '0.00', lines: [] };

interface Figures {
  revenue: string;
  costSold: string;
  comps: string;
  waste: string;
  loss: string;
  grossProfit: string;
  otherIncome: { total: string; lines: unknown[] };
  expenses: { total: string; byCategory: unknown[] };
  netProfit?: string;
  buckets: { soldLines: number; compLines: number; wasteLines: number; returnedLines: number };
  linesWithoutCost: number;
}

interface Pnl {
  period: string;
  from: string;
  to: string;
  partial: boolean;
  current: Figures;
  previous: Figures & { from: string; to: string };
  months?: Array<{ month: string; revenue: string; grossProfit: string; netProfit: string }>;
}

const ZERO: Figures = {
  revenue: '0.00',
  costSold: '0.00',
  comps: '0.00',
  waste: '0.00',
  loss: '0.00',
  grossProfit: '0.00',
  otherIncome: NO_OTHER_INCOME,
  expenses: { total: '0.00', byCategory: [] },
  netProfit: '0.00',
  buckets: { soldLines: 0, compLines: 0, wasteLines: 0, returnedLines: 0 },
  linesWithoutCost: 0,
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** Calendar arithmetic written here on purpose: the specs never ask the code under test for an expected date. */
function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

describe('Finance P&L API (e2e, BRIEF-131 AC 1-6, 8-10)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerToken: string;
  let staffToken: string;
  let catalog: Catalog;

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
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Mint', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Ploy', 'พนักงาน');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    catalog = await buildCatalog(dataSource);
  });

  it('AC 1, 2: a month puts every line in one bucket and compares with the month before', async () => {
    await buildNovember(dataSource, catalog);

    const body = await pnl('month', '2026-11-15');

    expect(body).toMatchObject({ period: 'month', from: '2026-11-01', to: '2026-11-30', partial: false });
    expect(body).not.toHaveProperty('months');
    expect(body.current).toEqual({
      revenue: '1080.00',
      costSold: '174.00',
      comps: '46.00',
      waste: '46.00',
      loss: '128.00',
      grossProfit: '686.00',
      otherIncome: NO_OTHER_INCOME,
      expenses: {
        total: '2000.00',
        byCategory: [
          await category('ค่าเช่า', '1000.00'),
          await category('ค่าแรง', '500.00'),
          await category('ค่าน้ำค่าไฟ', '300.00'),
          await category('อื่นๆ', '200.00'),
        ],
      },
      netProfit: '-1314.00',
      buckets: { soldLines: 5, compLines: 1, wasteLines: 1, returnedLines: 2 },
      linesWithoutCost: 1,
    });
    expect(body.previous).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
      revenue: '150.00',
      costSold: '46.00',
      comps: '0.00',
      waste: '0.00',
      loss: '4.00',
      grossProfit: '100.00',
      otherIncome: NO_OTHER_INCOME,
      expenses: {
        total: '2200.00',
        byCategory: [
          await category('ค่าเช่า', '1000.00'),
          await category('ค่าซ่อม', '700.00'),
          await category('อื่นๆ', '500.00'),
        ],
      },
      netProfit: '-2100.00',
      buckets: { soldLines: 1, compLines: 0, wasteLines: 0, returnedLines: 0 },
      linesWithoutCost: 0,
    });
  });

  it('AC 3: a stock receipt adds only its is_expense line to expenses and changes no bucket (BRIEF-149 F1)', async () => {
    await buildNovember(dataSource, catalog);
    const before = await pnl('month', '2026-11-15');

    await insertStockReceipt(dataSource, catalog.whisky, '2026-11-12');

    const after = await pnl('month', '2026-11-15');
    expect(after.current.expenses.total).toBe('2240.00');
    expect(after.current.expenses.byCategory).toContainEqual(await category('วัตถุดิบไม่นับสต็อก', '240.00'));
    expect(after.current.netProfit).toBe('-1554.00');
    const { expenses: _expenses, netProfit: _netProfit, ...buckets } = after.current;
    const { expenses: _before, netProfit: _beforeNet, ...bucketsBefore } = before.current;
    expect(buckets).toEqual(bucketsBefore);
    expect(after.previous).toEqual(before.previous);
  });

  it('AC 4: a day has no net profit and no recurring cost', async () => {
    await buildNovember(dataSource, catalog);

    const body = await pnl('day', '2026-11-30');

    expect(body).toMatchObject({ period: 'day', from: '2026-11-30', to: '2026-11-30', partial: false });
    expect(body.current).not.toHaveProperty('netProfit');
    expect(body.previous).not.toHaveProperty('netProfit');
    expect(body.current).toEqual({
      revenue: '340.00',
      costSold: '92.00',
      comps: '46.00',
      waste: '0.00',
      loss: '8.00',
      grossProfit: '194.00',
      otherIncome: NO_OTHER_INCOME,
      expenses: { total: '300.00', byCategory: [await category('ค่าน้ำค่าไฟ', '300.00')] },
      buckets: { soldLines: 1, compLines: 1, wasteLines: 0, returnedLines: 0 },
      linesWithoutCost: 0,
    });
    expect(body.previous).toMatchObject({
      from: '2026-11-23',
      to: '2026-11-23',
      revenue: '0.00',
      grossProfit: '0.00',
      expenses: { total: '200.00', byCategory: [await category('อื่นๆ', '200.00')] },
    });
  });

  it('AC 5: a year totals its months and lists all twelve', async () => {
    await placeLine(dataSource, catalog, { variant: catalog.nuts, day: '2026-03-10', quantity: 2, price: '80.00' });
    await placeLine(dataSource, catalog, { variant: catalog.nuts, day: '2026-11-10', price: '80.00' });
    await insertExpense(dataSource, { category: 'อื่นๆ', amount: '50.00', on: '2026-11-12' });

    const body = await pnl('year', '2026-06-01');

    expect(body).toMatchObject({ period: 'year', from: '2026-01-01', to: '2026-12-31' });
    expect(body.previous.from).toBe('2025-01-01');
    expect(body.current).toMatchObject({
      revenue: '240.00',
      grossProfit: '240.00',
      expenses: { total: '50.00' },
      netProfit: '190.00',
      buckets: { soldLines: 2, compLines: 0, wasteLines: 0, returnedLines: 0 },
    });
    const filled: Record<string, [string, string]> = { '03': ['160.00', '160.00'], '11': ['80.00', '30.00'] };
    expect(body.months).toEqual(
      Array.from({ length: 12 }, (_, index) => {
        const [revenue, netProfit] = filled[pad(index + 1)] ?? ['0.00', '0.00'];
        return { month: `2026-${pad(index + 1)}`, revenue, grossProfit: revenue, netProfit };
      }),
    );
  });

  it('AC 5: a month with more than 500 manual expenses is counted in full', async () => {
    await dataSource.query(
      `INSERT INTO expense (category_id, amount, incurred_on)
       SELECT c.id, 1.00, DATE '2026-08-15' FROM expense_category c, generate_series(1, 501) WHERE c.name = 'อื่นๆ'`,
    );

    expect((await pnl('month', '2026-08-01')).current.expenses.total).toBe('501.00');
    expect((await pnl('year', '2026-08-01')).current.expenses.total).toBe('501.00');
  });

  it('AC 5: months that have not started carry no recurring cost', async () => {
    const year = Number(today().slice(0, 4));
    await insertRecurring(dataSource, { category: 'ค่าเช่า', amount: '1000.00', from: `${year}-01-01` });

    const nextYear = await pnl('year', `${year + 1}-06-01`);
    const nextYearMonth = await pnl('month', `${year + 1}-06-01`);

    expect(nextYear.current.expenses).toEqual({ total: '0.00', byCategory: [] });
    expect(nextYear.months?.map((month) => month.netProfit)).toEqual(Array<string>(12).fill('0.00'));
    expect(nextYearMonth.current.expenses).toEqual({ total: '0.00', byCategory: [] });
    expect(nextYearMonth.partial).toBe(false);
  });

  it('AC 6: a month that has not ended compares with the same days of last month', async () => {
    const now = today();
    const [year = 0, month = 0, day = 0] = now.split('-').map(Number);
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevLength = lastDayOfMonth(prevYear, prevMonth);
    const prevFrom = `${prevYear}-${pad(prevMonth)}-01`;
    const prevTo = `${prevYear}-${pad(prevMonth)}-${pad(Math.min(day, prevLength))}`;
    const nuts = { variant: catalog.nuts, price: '80.00' };
    await placeLine(dataSource, catalog, { ...nuts, day: now });
    await placeLine(dataSource, catalog, { ...nuts, day: prevTo });
    if (day < prevLength) {
      const prevEnd = `${prevYear}-${pad(prevMonth)}-${pad(prevLength)}`;
      await placeLine(dataSource, catalog, { ...nuts, day: prevEnd, quantity: 5 });
    }
    await insertRecurring(dataSource, { category: 'ค่าเช่า', amount: '1000.00', from: prevFrom });

    const body = await pnl('month', now);

    expect(body.partial).toBe(true);
    expect(body.current).toMatchObject({ revenue: '80.00', expenses: { total: '1000.00' } });
    // The partial span still carries the whole monthly amount (O-7).
    expect(body.previous).toMatchObject({ from: prevFrom, to: prevTo, revenue: '80.00', expenses: { total: '1000.00' } });
  });

  it('AC 6: today compares with last week up to the same time', async () => {
    const now = today();
    const before = addDays(now, -7);
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const nuts = { variant: catalog.nuts, price: '80.00' };
    await placeLine(dataSource, catalog, { ...nuts, day: now });
    await placeLine(dataSource, catalog, { ...nuts, day: before, createdAt: new Date(weekAgo - 3600 * 1000) });
    await placeLine(dataSource, catalog, {
      ...nuts,
      day: before,
      quantity: 2,
      createdAt: new Date(weekAgo + 3600 * 1000),
    });
    // Stock-check rows and expenses are not order lines: they stay whole-day.
    await insertStockRow(dataSource, { itemId: catalog.whisky, type: 'loss', delta: -10, at: `${before}T23:00:00+07:00` });
    await insertExpense(dataSource, { category: 'อื่นๆ', amount: '30.00', on: before });

    const body = await pnl('day', now);

    expect(body.partial).toBe(true);
    expect(body.current.revenue).toBe('80.00');
    expect(body.previous).toMatchObject({
      from: before,
      to: before,
      revenue: '80.00',
      loss: '8.00',
      expenses: { total: '30.00' },
      buckets: { soldLines: 1, compLines: 0, wasteLines: 0, returnedLines: 0 },
    });
  });

  it('AC 6: a year that has not ended compares with 1 January to the same date last year', async () => {
    const now = today();
    const [year = 0, month = 0] = now.split('-').map(Number);
    const monthDay = now.slice(5) === '02-29' ? '02-28' : now.slice(5);
    const prevTo = `${year - 1}-${monthDay}`;
    const nuts = { variant: catalog.nuts, price: '80.00' };
    await placeLine(dataSource, catalog, { ...nuts, day: now });
    await placeLine(dataSource, catalog, { ...nuts, day: prevTo });
    if (monthDay !== '12-31') await placeLine(dataSource, catalog, { ...nuts, day: `${year - 1}-12-31`, quantity: 5 });
    await insertRecurring(dataSource, { category: 'ค่าเช่า', amount: '100.00', from: `${year - 1}-01-01` });

    const body = await pnl('year', now);

    const rentToDate = `${month * 100}.00`;
    expect(body.partial).toBe(true);
    expect(body.current).toMatchObject({ revenue: '80.00', expenses: { total: rentToDate } });
    expect(body.previous).toMatchObject({
      from: `${year - 1}-01-01`,
      to: prevTo,
      revenue: '80.00',
      expenses: { total: rentToDate },
    });
  });

  it('AC 8: a bad or missing period or date is a validation error on both routes', async () => {
    const queries = [
      'period=week&date=2026-11-15',
      'period=month&date=2026-13-01',
      'period=month&date=2026-11',
      'date=2026-11-15',
      'period=month',
    ];
    for (const route of ['/pnl', '/pnl/items']) {
      for (const query of queries) {
        const response = await get(ownerToken, `${route}?${query}`);
        expect({ url: `${route}?${query}`, status: response.status, code: response.body.code }).toEqual({
          url: `${route}?${query}`,
          status: 400,
          code: 'VALIDATION_ERROR',
        });
      }
    }
  });

  it('AC 9: a manager and a staff member are refused on both routes', async () => {
    for (const token of [managerToken, staffToken]) {
      for (const route of ['/pnl', '/pnl/items']) {
        const response = await get(token, `${route}?period=month&date=2026-11-15`);
        expect(response.status).toBe(403);
      }
    }
  });

  it('AC 10: a period with nothing in it is all zeros', async () => {
    const body = await pnl('month', '2026-05-15');
    const items = await get(ownerToken, '/pnl/items?period=month&date=2026-05-15');

    expect(body.current).toEqual(ZERO);
    expect(body.previous).toEqual({ ...ZERO, from: '2026-04-01', to: '2026-04-30' });
    expect(items.status).toBe(200);
    expect(items.body.data).toEqual([]);
  });

  function today(): string {
    return businessDate(new Date(), '06:00:00');
  }

  function get(token: string, path: string) {
    return request(app.getHttpServer()).get(`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  async function pnl(period: string, date: string): Promise<Pnl> {
    const response = await get(ownerToken, `/pnl?period=${period}&date=${date}`);
    expect(response.status).toBe(200);
    return response.body.data as Pnl;
  }

  async function category(name: string, amount: string) {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM expense_category WHERE name = $1`, [
      name,
    ]);
    return { categoryId: rows[0]?.id, name, deleted: false, amount };
  }
});
