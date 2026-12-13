import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const SEEDED = ['ค่าเช่า', 'ค่าแรง', 'ค่าน้ำค่าไฟ', 'ค่านักดนตรี', 'ค่าซ่อม', 'วัตถุดิบไม่นับสต็อก', 'อื่นๆ'];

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

describe('Finance expenses API (e2e, BRIEF-122 AC 6-11, 16)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
  let ownerToken: string;
  let managerToken: string;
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
    await clearFinanceIfPresent();
    await app.close();
  });

  beforeEach(async () => {
    await clearFinanceIfPresent();
    await app.get(RedisService).client.flushdb();
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
    ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Mint', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Ploy', 'พนักงาน');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await call(ownerToken, 'put', '/me/pin', { pin: '1234' }).then((r) => expect(r.status).toBe(200));
    await call(managerToken, 'put', '/me/pin', { pin: '5678' }).then((r) => expect(r.status).toBe(200));
  });

  it('AC 6: records a manual expense and edits it with the whole form', async () => {
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const created = await call(ownerToken, 'post', '/expenses', {
      categoryId: utilities,
      amount: '2800.00',
      incurredOn: '2026-11-30',
      note: 'ค่าน้ำ พ.ย.',
    });
    expect(created.status).toBe(201);
    const row = created.body.data as ExpenseRow;
    expect(row.sourceRef).toBeTypeOf('string');
    expect(row).toEqual({
      source: 'manual',
      sourceRef: row.sourceRef,
      categoryId: utilities,
      categoryName: 'ค่าน้ำค่าไฟ',
      categoryDeleted: false,
      amount: '2800.00',
      incurredOn: '2026-11-30',
      label: 'ค่าน้ำ พ.ย.',
    });

    const edited = await call(ownerToken, 'patch', `/expenses/${row.sourceRef}`, {
      categoryId: utilities,
      amount: '2900.00',
      incurredOn: '2026-11-30',
      note: 'ค่าน้ำ พ.ย.',
    });
    expect(edited.status).toBe(200);
    expect(edited.body.data).toEqual({ ...row, amount: '2900.00' });
  });

  it('AC 7: rejects every body that breaks a P-5 rule on POST and on PATCH, writing nothing', async () => {
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const deleted = await categoryId('อื่นๆ');
    const inactive = await categoryId('ค่าซ่อม');
    const system = await categoryId('วัตถุดิบไม่นับสต็อก');
    await dataSource.query(`UPDATE expense_category SET deleted_at = NOW() WHERE id = $1`, [deleted]);
    await dataSource.query(`UPDATE expense_category SET is_active = false WHERE id = $1`, [inactive]);
    const valid = { categoryId: utilities, amount: '500.00', incurredOn: '2026-11-12', note: null };
    const existing = await createExpense(valid);
    const before = await expenseRow(existing);

    const bodies = [
      { ...valid, amount: '0' },
      { ...valid, amount: '0.00' },
      { ...valid, amount: '-1.00' },
      { ...valid, amount: '12.345' },
      { ...valid, amount: '100' },
      { ...valid, incurredOn: '2026-02-30' },
      { ...valid, categoryId: UNKNOWN },
      { ...valid, categoryId: deleted },
      { ...valid, categoryId: inactive },
      { ...valid, categoryId: system },
      { ...valid, note: 'ก'.repeat(501) },
    ];
    for (const body of bodies) {
      const posted = await call(ownerToken, 'post', '/expenses', body);
      expect(posted.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(posted.body.code).toBe('VALIDATION_ERROR');
      const patched = await call(ownerToken, 'patch', `/expenses/${existing}`, body);
      expect(patched.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(patched.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await expenseCount()).toBe(1);
    expect(await expenseRow(existing)).toEqual(before);
  });

  it('AC 8: a month lists its manual rows and one row per counting template, newest first', async () => {
    const fixture = await seedMonthFixture();

    const response = await call(ownerToken, 'get', '/expenses?month=2026-11');
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([
      expect.objectContaining({ source: 'manual', sourceRef: fixture.nov30, incurredOn: '2026-11-30', amount: '2800.00' }),
      expect.objectContaining({ source: 'manual', sourceRef: fixture.nov08, incurredOn: '2026-11-08', amount: '15600.00' }),
      {
        source: 'recurring',
        sourceRef: fixture.templateA,
        categoryId: fixture.rent,
        categoryName: 'ค่าเช่า',
        categoryDeleted: false,
        amount: '25000.00',
        incurredOn: '2026-11-01',
        label: 'ค่าเช่าร้าน',
      },
    ]);
  });

  it('AC 9: a category lists its manual rows across months; month + category, neither, or a bad month is 400', async () => {
    const fixture = await seedMonthFixture();

    const byCategory = await call(ownerToken, 'get', `/expenses?categoryId=${fixture.utilities}`);
    expect(byCategory.status).toBe(200);
    const rows = byCategory.body.data as ExpenseRow[];
    expect(rows.map((row) => [row.source, row.sourceRef])).toEqual([
      ['manual', fixture.nov30],
      ['manual', fixture.oct31],
    ]);

    const rentOnly = await call(ownerToken, 'get', `/expenses?categoryId=${fixture.rent}`);
    expect(rentOnly.status).toBe(200);
    expect(rentOnly.body.data).toEqual([]);

    for (const query of [`?month=2026-11&categoryId=${fixture.utilities}`, '', '?month=2026-13']) {
      const rejected = await call(ownerToken, 'get', `/expenses${query}`);
      expect(rejected.status, query).toBe(400);
      expect(rejected.body.code).toBe('VALIDATION_ERROR');
    }
  });

  it('AC 10: delete with the PIN of a finance:manage holder soft-deletes the row and writes one audit row', async () => {
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const expense = await createExpense({ categoryId: utilities, amount: '700.00', incurredOn: '2026-11-05', note: null });

    const deleted = await call(ownerToken, 'delete', `/expenses/${expense}`, { pin: '1234' });
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toEqual({ ok: true });

    const row = await expenseRow(expense);
    expect(row.deleted_at).not.toBeNull();
    expect(row.deleted_by).toBe(ownerId);
    const month = (await call(ownerToken, 'get', '/expenses?month=2026-11')).body.data as ExpenseRow[];
    expect(month.map((r) => r.sourceRef)).not.toContain(expense);

    const audits: Array<{ action: string; changed_fields: Record<string, { from: unknown; to: unknown }> }> =
      await dataSource.query(
        `SELECT action, changed_fields FROM audit_log WHERE entity = 'expense' AND entity_id = $1`,
        [expense],
      );
    expect(audits).toHaveLength(1);
    const audit = audits[0];
    assert(audit, 'one audit row');
    expect(audit.action).toBe('UPDATE');
    expect(audit.changed_fields.deleted_at?.from).toBeNull();
    expect(audit.changed_fields.deleted_at?.to).toBeTypeOf('string');
    expect(audit.changed_fields.approved_by).toEqual({ from: null, to: ownerId });
  });

  it('AC 11: wrong or unentitled PIN 422, non-manual row 409, unknown or deleted id 404, malformed PIN 400', async () => {
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const musicians = await categoryId('ค่านักดนตรี');
    const wages = await categoryId('ค่าแรง');
    const expense = await createExpense({ categoryId: utilities, amount: '450.00', incurredOn: '2026-11-06', note: null });
    const inserted: Array<{ id: string; source: string }> = await dataSource.query(
      `INSERT INTO expense (category_id, amount, incurred_on, source, source_id)
       VALUES ($1, 3000.00, '2026-11-28', 'event', uuid_generate_v4()), ($2, 12000.00, '2026-11-15', 'payroll', uuid_generate_v4())
       RETURNING id, source`,
      [musicians, wages],
    );

    for (const pin of ['0000', '5678']) {
      const refused = await call(ownerToken, 'delete', `/expenses/${expense}`, { pin });
      expect(refused.status, pin).toBe(422);
      expect(refused.body.code).toBe('PIN_INVALID');
    }
    expect(await expenseRow(expense)).toMatchObject({ deleted_at: null, deleted_by: null });
    expect(await app.get(RedisService).client.get(`pin:throttle:${ownerId}`)).toBe('2');

    for (const row of inserted) {
      const refused = await call(ownerToken, 'delete', `/expenses/${row.id}`, { pin: '1234' });
      expect(refused.status, row.source).toBe(409);
      expect(refused.body.code).toBe('EXPENSE_NOT_MANUAL');
    }

    expect((await call(ownerToken, 'delete', `/expenses/${expense}`, { pin: '1234' })).status).toBe(200);
    for (const id of [UNKNOWN, expense]) {
      const missing = await call(ownerToken, 'delete', `/expenses/${id}`, { pin: '1234' });
      expect(missing.status, id).toBe(404);
      expect(missing.body.code).toBe('NOT_FOUND');
    }

    const malformed = await call(ownerToken, 'delete', `/expenses/${expense}`, { pin: '12' });
    expect(malformed.status).toBe(400);
    expect(malformed.body.code).toBe('VALIDATION_ERROR');
  });

  it('AC 16: Manager and Staff get 403 on every expense route; Owner gets 404 on a random or malformed id', async () => {
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const body = { categoryId: utilities, amount: '300.00', incurredOn: '2026-11-03', note: null };
    const expense = await createExpense(body);
    const routes: Array<[Method, string, object | undefined]> = [
      ['get', '/expenses?month=2026-11', undefined],
      ['post', '/expenses', body],
      ['patch', `/expenses/${expense}`, body],
      ['delete', `/expenses/${expense}`, { pin: '1234' }],
    ];
    for (const token of [managerToken, staffToken]) {
      for (const [method, url, payload] of routes) {
        const response = await call(token, method, url, payload);
        expect(response.status, `${method} ${url}`).toBe(403);
        expect(response.body.code).toBe('FORBIDDEN');
      }
    }

    for (const id of [UNKNOWN, 'abc']) {
      const patched = await call(ownerToken, 'patch', `/expenses/${id}`, body);
      expect(patched.status).toBe(404);
      expect(patched.body.code).toBe('NOT_FOUND');
      const deleted = await call(ownerToken, 'delete', `/expenses/${id}`, { pin: '1234' });
      expect(deleted.status).toBe(404);
      expect(deleted.body.code).toBe('NOT_FOUND');
    }
  });

  async function seedMonthFixture(): Promise<{
    utilities: string;
    rent: string;
    nov30: string;
    nov08: string;
    oct31: string;
    templateA: string;
  }> {
    const utilities = await categoryId('ค่าน้ำค่าไฟ');
    const wages = await categoryId('ค่าแรง');
    const rent = await categoryId('ค่าเช่า');
    const nov30 = await createExpense({ categoryId: utilities, amount: '2800.00', incurredOn: '2026-11-30', note: 'ค่าน้ำ พ.ย.' });
    const nov08 = await createExpense({ categoryId: wages, amount: '15600.00', incurredOn: '2026-11-08', note: null });
    const oct31 = await createExpense({ categoryId: utilities, amount: '900.00', incurredOn: '2026-10-31', note: null });
    const nov15 = await createExpense({ categoryId: utilities, amount: '400.00', incurredOn: '2026-11-15', note: null });
    await dataSource.query(`UPDATE expense SET deleted_at = NOW() WHERE id = $1`, [nov15]);
    const templateA = await insertTemplate(rent, 'ค่าเช่าร้าน', '2026-01-01', null);
    await insertTemplate(rent, 'ค่าเช่าโกดัง', '2026-12-01', null);
    await insertTemplate(rent, 'ค่าเช่าเครื่องเสียง', '2026-01-01', '2026-10-31');
    return { utilities, rent, nov30, nov08, oct31, templateA };
  }

  async function call(token: string, method: Method | 'put', url: string, body?: object): Promise<request.Response> {
    const pending = request(app.getHttpServer())[method](`/api${url}`).set({ Authorization: `Bearer ${token}` });
    if (body === undefined) return await pending;
    return await pending.send(body);
  }

  async function createExpense(body: {
    categoryId: string;
    amount: string;
    incurredOn: string;
    note: string | null;
  }): Promise<string> {
    const response = await call(ownerToken, 'post', '/expenses', body);
    expect(response.status).toBe(201);
    return response.body.data.sourceRef as string;
  }

  async function insertTemplate(category: string, name: string, from: string, until: string | null): Promise<string> {
    const amount = name === 'ค่าเช่าร้าน' ? '25000.00' : '5000.00';
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO recurring_expense (category_id, name, amount, active_from, active_until)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [category, name, amount, from, until],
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

  async function expenseRow(id: string): Promise<Record<string, unknown>> {
    const rows: Array<Record<string, unknown>> = await dataSource.query(
      `SELECT category_id, amount, incurred_on::text AS incurred_on, note, source, deleted_at, deleted_by, updated_at
         FROM expense WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    assert(row, 'expense row exists');
    return row;
  }

  async function expenseCount(): Promise<number> {
    const [row]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM expense`);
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
