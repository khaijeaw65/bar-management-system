import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { MigrationInterface } from 'typeorm';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { addDays, businessDate } from '../src/common/business-date.js';
import { migrations } from '../src/providers/database/migrations.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { buildCatalog, buildNovember, insertStockItem } from './finance-pnl-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const RECEIPT_CATEGORY = 'วัตถุดิบไม่นับสต็อก';
const PERFORMER_CATEGORY = 'ค่านักดนตรี (อีเวนต์)';
const MUSICIANS = 'ค่านักดนตรี';
const NO_OTHER_INCOME = { total: '0.00', lines: [] };

type Method = 'get' | 'post' | 'patch' | 'delete';

interface ExpenseRow {
  source: string;
  sourceRef: string;
  categoryId: string;
  categoryName: string;
  categoryDeleted: boolean;
  amount: string;
  incurredOn: string;
  label: string | null;
}

interface Figures {
  revenue: string;
  grossProfit: string;
  otherIncome: { total: string; lines: Array<{ kind: string; amount: string }> };
  expenses: { total: string; byCategory: Array<{ categoryId: string; name: string; deleted: boolean; amount: string }> };
  netProfit?: string;
  buckets: { soldLines: number; compLines: number; wasteLines: number; returnedLines: number };
}

interface Pnl {
  current: Figures;
  previous: Figures & { from: string; to: string };
  months?: Array<{ month: string; revenue: string; grossProfit: string; netProfit: string }>;
}

interface ReceiptLine {
  description: string;
  total: string;
  isExpense: boolean;
}

interface PaymentInput {
  kind: 'deposit' | 'fee';
  status: 'pending' | 'paid' | 'applied' | 'refunded' | 'forfeited';
  amount: string;
  paidAt: string | null;
  startsAt: string;
}

describe('Finance other sources (e2e, BRIEF-149 AC 1-10)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerToken: string;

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
    // Cut-off is the column default, 06:00 (VenueAndMenu migration).
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Mint', 'ผู้จัดการ');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    managerToken = (await staffSession(app, managerId)).accessToken;
  });

  it('AC 1: only the is_expense line of a receipt is an expense, in the system category, on its business day', async () => {
    const [iceLine] = await insertReceipt('2026-11-12T12:00:00+07:00', [
      { description: 'น้ำแข็ง', total: '120.00', isExpense: true },
      { description: 'วิสกี้', total: '300.00', isExpense: false },
    ]);
    const receiptCategory = await categoryId(RECEIPT_CATEGORY);

    expect(await listMonth('2026-11')).toEqual([
      {
        source: 'receipt',
        sourceRef: iceLine,
        categoryId: receiptCategory,
        categoryName: RECEIPT_CATEGORY,
        categoryDeleted: false,
        amount: '120.00',
        incurredOn: '2026-11-12',
        label: 'น้ำแข็ง',
      },
    ]);
    const body = await pnl('month', '2026-11-01');
    expect(body.current.expenses).toEqual({
      total: '120.00',
      byCategory: [{ categoryId: receiptCategory, name: RECEIPT_CATEGORY, deleted: false, amount: '120.00' }],
    });
    expect(body.current.netProfit).toBe('-120.00');
  });

  it('AC 2: a cancelled receipt counts nowhere', async () => {
    await insertReceipt(
      '2026-11-12T12:00:00+07:00',
      [
        { description: 'น้ำแข็ง', total: '120.00', isExpense: true },
        { description: 'วิสกี้', total: '300.00', isExpense: false },
      ],
      true,
    );

    expect(await listMonth('2026-11')).toEqual([]);
    expect((await pnl('month', '2026-11-01')).current.expenses).toEqual({ total: '0.00', byCategory: [] });
  });

  it('AC 3: only a published event with a fee is a performer expense; expense rows with source event never count', async () => {
    const published = await insertEvent({ title: 'Jazz Night', startsAt: '2026-11-20T21:00:00+07:00', fee: '3000.00' });
    await insertEvent({ title: 'Cancelled', startsAt: '2026-11-21T21:00:00+07:00', fee: '2000.00', status: 'cancelled' });
    await insertEvent({ title: 'Draft', startsAt: '2026-11-22T21:00:00+07:00', fee: '1000.00', status: 'draft' });
    await insertEvent({ title: 'No fee', startsAt: '2026-11-23T21:00:00+07:00', fee: null });
    await insertSourcedExpense({ source: 'event', category: MUSICIANS, amount: '3000.00', on: '2026-11-20' });
    const performerCategory = await categoryId(PERFORMER_CATEGORY);

    expect(await listMonth('2026-11')).toEqual([
      {
        source: 'event',
        sourceRef: published,
        categoryId: performerCategory,
        categoryName: PERFORMER_CATEGORY,
        categoryDeleted: false,
        amount: '3000.00',
        incurredOn: '2026-11-20',
        label: 'Jazz Night',
      },
    ]);
    expect((await pnl('month', '2026-11-01')).current.expenses).toEqual({
      total: '3000.00',
      byCategory: [{ categoryId: performerCategory, name: PERFORMER_CATEGORY, deleted: false, amount: '3000.00' }],
    });
  });

  it('AC 4: a payroll expense row is listed and counted under its category; a soft-deleted one is not', async () => {
    const payroll = await insertSourcedExpense({
      source: 'payroll',
      category: 'ค่าแรง',
      amount: '9000.00',
      on: '2026-11-25',
      note: 'ค่าแรง พ.ย.',
    });
    await insertSourcedExpense({ source: 'payroll', category: 'ค่าแรง', amount: '5000.00', on: '2026-11-26', deleted: true });
    const wages = await categoryId('ค่าแรง');

    expect(await listMonth('2026-11')).toEqual([
      {
        source: 'payroll',
        sourceRef: payroll,
        categoryId: wages,
        categoryName: 'ค่าแรง',
        categoryDeleted: false,
        amount: '9000.00',
        incurredOn: '2026-11-25',
        label: 'ค่าแรง พ.ย.',
      },
    ]);
    expect((await pnl('month', '2026-11-01')).current.expenses).toEqual({
      total: '9000.00',
      byCategory: [{ categoryId: wages, name: 'ค่าแรง', deleted: false, amount: '9000.00' }],
    });
  });

  it('AC 5: other income = kept fees + forfeited deposits + paid tickets, one line per kind, largest first', async () => {
    await insertPayment({ kind: 'fee', status: 'paid', amount: '5000.00', paidAt: '2026-11-05T20:00:00+07:00', startsAt: '2026-11-20T19:00:00+07:00' });
    await insertPayment({ kind: 'fee', status: 'forfeited', amount: '2000.00', paidAt: '2026-11-06T20:00:00+07:00', startsAt: '2026-11-21T19:00:00+07:00' });
    await insertPayment({ kind: 'fee', status: 'refunded', amount: '4000.00', paidAt: '2026-11-07T20:00:00+07:00', startsAt: '2026-11-22T19:00:00+07:00' });
    await insertPayment({ kind: 'fee', status: 'pending', amount: '3000.00', paidAt: null, startsAt: '2026-11-23T19:00:00+07:00' });
    // Dated by the booking, not the payment: paid in October, forfeited for a November booking.
    await insertPayment({ kind: 'deposit', status: 'forfeited', amount: '500.00', paidAt: '2026-10-30T20:00:00+07:00', startsAt: '2026-11-08T19:00:00+07:00' });
    await insertPayment({ kind: 'deposit', status: 'applied', amount: '700.00', paidAt: '2026-11-09T19:00:00+07:00', startsAt: '2026-11-09T19:00:00+07:00' });
    await insertPayment({ kind: 'deposit', status: 'paid', amount: '800.00', paidAt: '2026-11-10T19:00:00+07:00', startsAt: '2026-11-10T19:00:00+07:00' });
    await insertHold({ status: 'paid', amount: '900.00', paidAt: '2026-11-11T20:00:00+07:00' });
    await insertHold({ status: 'held', amount: '600.00', paidAt: null });
    await insertHold({ status: 'rejected', amount: '300.00', paidAt: null });

    const body = await pnl('month', '2026-11-01');

    expect(body.current.otherIncome).toEqual({
      total: '8400.00',
      lines: [
        { kind: 'whole_bar_fee', amount: '7000.00' },
        { kind: 'ticket', amount: '900.00' },
        { kind: 'forfeited_deposit', amount: '500.00' },
      ],
    });
    expect(body.current).toMatchObject({ grossProfit: '0.00', expenses: { total: '0.00' }, netProfit: '8400.00' });
    expect(body.previous.otherIncome).toEqual(NO_OTHER_INCOME);
    const refused = await call(managerToken, 'get', '/pnl?period=month&date=2026-11-01');
    expect(refused.status).toBe(403);
  });

  it('AC 6: each row lands on its business day; 1 s before the cut-off is the day before; day views have no net profit', async () => {
    const [beforeCutoff] = await insertReceipt('2026-11-15T05:59:59+07:00', [
      { description: 'ก่อนตัดวัน', total: '10.00', isExpense: true },
    ]);
    const [atCutoff] = await insertReceipt('2026-11-15T06:00:00+07:00', [
      { description: 'ตอนตัดวัน', total: '20.00', isExpense: true },
    ]);
    await insertHold({ status: 'paid', amount: '50.00', paidAt: '2026-11-15T12:00:00+07:00' });
    await insertPayment({ kind: 'fee', status: 'paid', amount: '1000.00', paidAt: '2026-12-01T05:59:00+07:00', startsAt: '2026-12-05T19:00:00+07:00' });

    const list = await listMonth('2026-11');
    expect(list.map((row) => [row.sourceRef, row.incurredOn])).toEqual([
      [atCutoff, '2026-11-15'],
      [beforeCutoff, '2026-11-14'],
    ]);

    const day14 = await pnl('day', '2026-11-14');
    expect(day14.current).not.toHaveProperty('netProfit');
    expect(day14.current).toMatchObject({ otherIncome: NO_OTHER_INCOME, expenses: { total: '10.00' } });
    const day15 = await pnl('day', '2026-11-15');
    expect(day15.current).not.toHaveProperty('netProfit');
    expect(day15.current).toMatchObject({
      otherIncome: { total: '50.00', lines: [{ kind: 'ticket', amount: '50.00' }] },
      expenses: { total: '20.00' },
    });
    const day30 = await pnl('day', '2026-11-30');
    expect(day30.current.otherIncome).toEqual({ total: '1000.00', lines: [{ kind: 'whole_bar_fee', amount: '1000.00' }] });
    expect((await pnl('day', '2026-12-01')).current.otherIncome).toEqual(NO_OTHER_INCOME);

    const month = await pnl('month', '2026-11-01');
    expect(month.current).toMatchObject({
      otherIncome: {
        total: '1050.00',
        lines: [
          { kind: 'whole_bar_fee', amount: '1000.00' },
          { kind: 'ticket', amount: '50.00' },
        ],
      },
      expenses: { total: '30.00' },
      netProfit: '1020.00',
    });
    expect((await pnl('month', '2026-12-01')).current.otherIncome).toEqual(NO_OTHER_INCOME);
    const year = await pnl('year', '2026-06-01');
    expect(year.months?.find((row) => row.month === '2026-11')?.netProfit).toBe('1020.00');
    expect(year.months?.find((row) => row.month === '2026-12')?.netProfit).toBe('0.00');
  });

  it('AC 7: with no rows in any new source the figures equal the BRIEF-131 fixture', async () => {
    await buildNovember(dataSource, await buildCatalog(dataSource));

    const month = await pnl('month', '2026-11-15');
    expect(month.current).toEqual({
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
    expect(month.previous).toMatchObject({ otherIncome: NO_OTHER_INCOME, expenses: { total: '2200.00' }, netProfit: '-2100.00' });

    const day = await pnl('day', '2026-11-30');
    expect(day.current).toEqual({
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

    // Year 2026 by hand: Oct + Nov lines; manual 500 (Oct) + 500 (Nov); recurring rent Oct-Dec 3000, wages Nov 500,
    // repairs Sep-Oct 1400, musicians Dec 800 (December has started).
    const year = await pnl('year', '2026-06-01');
    expect(year.current).toEqual({
      revenue: '1230.00',
      costSold: '220.00',
      comps: '46.00',
      waste: '46.00',
      loss: '132.00',
      grossProfit: '786.00',
      otherIncome: NO_OTHER_INCOME,
      expenses: {
        total: '6700.00',
        byCategory: [
          await category('ค่าเช่า', '3000.00'),
          await category('ค่าซ่อม', '1400.00'),
          await category(MUSICIANS, '800.00'),
          await category('อื่นๆ', '700.00'),
          await category('ค่าแรง', '500.00'),
          await category('ค่าน้ำค่าไฟ', '300.00'),
        ],
      },
      netProfit: '-5914.00',
      buckets: { soldLines: 6, compLines: 1, wasteLines: 1, returnedLines: 2 },
      linesWithoutCost: 1,
    });
    expect(year.months?.find((row) => row.month === '2026-11')).toEqual({
      month: '2026-11',
      revenue: '1080.00',
      grossProfit: '686.00',
      netProfit: '-1314.00',
    });
  });

  it('AC 8: months and the previous span read the new sources by their own days; rows after today do not count yet', async () => {
    await insertReceipt('2026-10-20T12:00:00+07:00', [{ description: 'น้ำแข็ง', total: '40.00', isExpense: true }]);
    await insertEvent({ title: 'Oct Live', startsAt: '2026-10-25T21:00:00+07:00', fee: '2000.00' });
    await insertHold({ status: 'paid', amount: '300.00', paidAt: '2026-11-03T20:00:00+07:00' });
    await insertSourcedExpense({ source: 'payroll', category: 'ค่าแรง', amount: '1000.00', on: '2026-11-28' });

    const year = await pnl('year', '2026-06-01');
    const netByMonth = Object.fromEntries((year.months ?? []).map((row) => [row.month, row.netProfit]));
    expect(netByMonth).toMatchObject({ '2026-10': '-2040.00', '2026-11': '-700.00', '2026-12': '0.00' });
    expect(year.current).toMatchObject({
      otherIncome: { total: '300.00', lines: [{ kind: 'ticket', amount: '300.00' }] },
      expenses: { total: '3040.00' },
      netProfit: '-2740.00',
    });
    const monthSum = (year.months ?? []).reduce((sum, row) => sum + Math.round(Number(row.netProfit) * 100), 0);
    expect(monthSum).toBe(-274000);

    const november = await pnl('month', '2026-11-15');
    expect(november.current).toMatchObject({ expenses: { total: '1000.00' }, otherIncome: { total: '300.00' } });
    expect(november.previous).toMatchObject({
      from: '2026-10-01',
      to: '2026-10-31',
      otherIncome: NO_OTHER_INCOME,
      expenses: { total: '2040.00' },
    });

    // Real clock: tomorrow's business day may fall in next month; the current month must not count it either way.
    const today = businessDate(new Date(), '06:00:00');
    const tomorrow = addDays(today, 1);
    const future = await insertEvent({ title: 'Tomorrow Live', startsAt: `${tomorrow}T20:00:00+07:00`, fee: '5000.00' });
    await insertPayment({ kind: 'fee', status: 'paid', amount: '6000.00', paidAt: `${tomorrow}T20:00:00+07:00`, startsAt: `${tomorrow}T20:00:00+07:00` });

    const thisMonth = await pnl('month', today);
    expect(thisMonth.current).toMatchObject({ expenses: { total: '0.00' }, otherIncome: NO_OTHER_INCOME });
    const tomorrowDay = await pnl('day', tomorrow);
    expect(tomorrowDay.current).toMatchObject({ expenses: { total: '0.00' }, otherIncome: NO_OTHER_INCOME });
    // The list still shows it (brief Rev 3, P-7): only the P&L waits for the day.
    expect((await listMonth(tomorrow.slice(0, 7))).map((row) => row.sourceRef)).toContain(future);
  });

  it('AC 9: only manual expenses can be edited or deleted; receipt-line and event ids are unknown expenses', async () => {
    const payroll = await insertSourcedExpense({ source: 'payroll', category: 'ค่าแรง', amount: '9000.00', on: '2026-11-25' });
    const [line] = await insertReceipt('2026-11-12T12:00:00+07:00', [
      { description: 'น้ำแข็ง', total: '120.00', isExpense: true },
    ]);
    assert(line, 'the receipt line was inserted');
    const event = await insertEvent({ title: 'Jazz Night', startsAt: '2026-11-20T21:00:00+07:00', fee: '3000.00' });
    const body = { categoryId: await categoryId('อื่นๆ'), amount: '10.00', incurredOn: '2026-11-01', note: null };

    for (const [id, status, code] of [
      [payroll, 409, 'EXPENSE_NOT_MANUAL'],
      [line, 404, 'NOT_FOUND'],
      [event, 404, 'NOT_FOUND'],
    ] as const) {
      const patched = await call(ownerToken, 'patch', `/expenses/${id}`, body);
      expect({ id, status: patched.status, code: patched.body.code }).toEqual({ id, status, code });
      const deleted = await call(ownerToken, 'delete', `/expenses/${id}`, { pin: '1234' });
      expect({ id, status: deleted.status, code: deleted.body.code }).toEqual({ id, status, code });
    }
  });

  it('AC 10: the performer category is system, refused to edit or delete; ค่านักดนตรี stays usable; down removes only it', async () => {
    const performer: Array<{ id: string; sort_order: number; is_system: boolean; is_active: boolean }> =
      await dataSource.query(
        `SELECT id, sort_order, is_system, is_active FROM expense_category WHERE name = $1 AND deleted_at IS NULL`,
        [PERFORMER_CATEGORY],
      );
    expect(performer.map(({ sort_order, is_system, is_active }) => ({ sort_order, is_system, is_active }))).toEqual([
      { sort_order: 8, is_system: true, is_active: true },
    ]);
    const performerId = performer[0]?.id;
    assert(performerId, 'the performer category exists');
    for (const [method, payload] of [
      ['patch', { name: 'x' }],
      ['patch', { isActive: false }],
      ['delete', { pin: '1234' }],
    ] as const) {
      const response = await call(ownerToken, method, `/expense-categories/${performerId}`, payload);
      expect({ method, status: response.status, code: response.body.code }).toEqual({
        method,
        status: 409,
        code: 'SYSTEM_CATEGORY',
      });
    }
    const manual = await call(ownerToken, 'post', '/expenses', {
      categoryId: await categoryId(MUSICIANS),
      amount: '1500.00',
      incurredOn: '2026-11-14',
      note: 'วงดนตรีเล่นสด',
    });
    expect(manual.status).toBe(201);

    const migration = registeredMigration('FinanceEventPerformerCategory1764600000000');
    const others = await categoryNames();
    const runner = dataSource.createQueryRunner();
    try {
      await migration.down(runner);
      expect(await categoryNames()).toEqual(others.filter((name) => name !== PERFORMER_CATEGORY));
    } finally {
      await migration.up(runner);
      await runner.release();
    }
    expect(await categoryNames()).toEqual(others);
    const restored: Array<{ is_system: boolean }> = await dataSource.query(
      `SELECT is_system FROM expense_category WHERE name = $1`,
      [PERFORMER_CATEGORY],
    );
    expect(restored).toEqual([{ is_system: true }]);
  });

  function call(token: string, method: Method, path: string, body?: object) {
    const pending = request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
    return body ? pending.send(body) : pending;
  }

  async function listMonth(month: string): Promise<ExpenseRow[]> {
    const response = await call(ownerToken, 'get', `/expenses?month=${month}`);
    expect(response.status).toBe(200);
    return response.body.data as ExpenseRow[];
  }

  async function pnl(period: string, date: string): Promise<Pnl> {
    const response = await call(ownerToken, 'get', `/pnl?period=${period}&date=${date}`);
    expect(response.status).toBe(200);
    return response.body.data as Pnl;
  }

  async function categoryId(name: string): Promise<string | undefined> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `SELECT id FROM expense_category WHERE name = $1 AND deleted_at IS NULL`,
      [name],
    );
    return rows[0]?.id;
  }

  async function category(name: string, amount: string) {
    return { categoryId: await categoryId(name), name, deleted: false, amount };
  }

  async function categoryNames(): Promise<string[]> {
    const rows: Array<{ name: string }> = await dataSource.query(`SELECT name FROM expense_category ORDER BY name`);
    return rows.map((row) => row.name);
  }

  async function insertId(sql: string, params: unknown[]): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(sql, params);
    const id = rows[0]?.id;
    assert(id, 'insert returned an id');
    return id;
  }

  /** One receipt with its lines; returns the line ids in order. A stock line gets a real stock item. */
  async function insertReceipt(receivedAt: string, lines: ReceiptLine[], cancelled = false): Promise<string[]> {
    const receiptId = await insertId(
      `INSERT INTO stock_receipt (client_key, source, received_at, total, payment_method, paid, cancelled_at)
       VALUES ($1, 'cash_buy', $2, 0, 'cash', true, $3) RETURNING id`,
      [randomUUID(), receivedAt, cancelled ? new Date() : null],
    );
    const ids: string[] = [];
    for (const [index, line] of lines.entries()) {
      const itemId = line.isExpense ? null : await insertStockItem(dataSource, `${line.description}-${index}`, 'A');
      ids.push(
        await insertId(
          `INSERT INTO stock_receipt_line (receipt_id, line_no, inventory_item_id, description, line_total, is_expense)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [receiptId, index + 1, itemId, line.description, line.total, line.isExpense],
        ),
      );
    }
    return ids;
  }

  async function insertEvent(input: {
    title: string;
    startsAt: string;
    fee: string | null;
    status?: 'draft' | 'published' | 'cancelled';
  }): Promise<string> {
    return insertId(
      `INSERT INTO event (kind, title, starts_at, ends_at, performer, performer_fee, status)
       VALUES ('open', $1, $2::timestamptz, $2::timestamptz + interval '3 hours', 'วงทดสอบ', $3, $4) RETURNING id`,
      [input.title, input.startsAt, input.fee, input.status ?? 'published'],
    );
  }

  /** reservation_payment is UNIQUE (reservation_id, kind): one reservation per payment row. */
  async function insertPayment(input: PaymentInput): Promise<void> {
    const reservationId = await insertId(
      `INSERT INTO reservation (scope, source, starts_at, guest_name, headcount, status)
       VALUES ($1, 'staff', $2, 'แขกทดสอบ', 2, 'booked') RETURNING id`,
      [input.kind === 'fee' ? 'whole_bar' : 'seats', input.startsAt],
    );
    await dataSource.query(
      `INSERT INTO reservation_payment (reservation_id, kind, amount, method, status, paid_at)
       VALUES ($1, $2, $3, 'cash', $4, $5)`,
      [reservationId, input.kind, input.amount, input.status, input.paidAt],
    );
  }

  /** A hold needs a parent event: a draft with no fee, so it adds no expense. */
  async function insertHold(input: { status: 'held' | 'paid' | 'rejected'; amount: string; paidAt: string | null }) {
    const eventId = await insertEvent({
      title: 'Ticketed',
      startsAt: '2026-11-28T21:00:00+07:00',
      fee: null,
      status: 'draft',
    });
    await dataSource.query(
      `INSERT INTO ticket_hold (event_id, buyer_name, consent_at, qty, unit_price, amount, qr_payload, expires_at,
         status, paid_at, phone_purge_at)
       VALUES ($1, 'ผู้ซื้อทดสอบ', NOW(), 1, $2, $2, 'qr-test', NOW() + interval '15 minutes', $3, $4,
         NOW() + interval '30 days')`,
      [eventId, input.amount, input.status, input.paidAt],
    );
  }

  async function insertSourcedExpense(input: {
    source: 'event' | 'payroll';
    category: string;
    amount: string;
    on: string;
    note?: string;
    deleted?: boolean;
  }): Promise<string> {
    return insertId(
      `INSERT INTO expense (category_id, amount, incurred_on, note, source, source_id, deleted_at)
       SELECT id, $2, $3, $4, $5, uuid_generate_v4(), $6 FROM expense_category WHERE name = $1 RETURNING id`,
      [input.category, input.amount, input.on, input.note ?? null, input.source, input.deleted ? new Date() : null],
    );
  }
});

/** Found through the registry, so a missing or unregistered migration fails on this assertion. */
function registeredMigration(name: string): MigrationInterface {
  const found = migrations.find((migration) => migration.name === name);
  assert(found, `${name} is registered in migrations.ts`);
  return new found();
}
