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
const SYSTEM_CATEGORY = 'วัตถุดิบไม่นับสต็อก';
const PERFORMER_CATEGORY = 'ค่านักดนตรี (อีเวนต์)';
const SEEDED = ['ค่าเช่า', 'ค่าแรง', 'ค่าน้ำค่าไฟ', 'ค่านักดนตรี', 'ค่าซ่อม', SYSTEM_CATEGORY, 'อื่นๆ', PERFORMER_CATEGORY];

type Method = 'get' | 'post' | 'patch' | 'delete';

interface CategoryResponse {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
}

describe('Finance expense categories API (e2e, BRIEF-122 AC 3-5, 15, 16)', () => {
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

  it('AC 3: lists the 8 seeded categories by sortOrder, isSystem only on the two system categories', async () => {
    const response = await call(ownerToken, 'get', '/expense-categories');
    expect(response.status).toBe(200);
    const rows = response.body.data as CategoryResponse[];
    expect(rows.map(({ name, sortOrder, isActive, isSystem }) => ({ name, sortOrder, isActive, isSystem }))).toEqual(
      SEEDED.map((name, index) => ({
        name,
        sortOrder: index + 1,
        isActive: true,
        isSystem: name === SYSTEM_CATEGORY || name === PERFORMER_CATEGORY,
      })),
    );
    for (const row of rows) expect(row.id).toBeTypeOf('string');
  });

  it('AC 4: adds a trimmed category at sortOrder 9, renames it, deactivates it (still listed); rejects empty and 101-char names', async () => {
    const created = await call(ownerToken, 'post', '/expense-categories', { name: '  ค่าโฆษณา ' });
    expect(created.status).toBe(201);
    const category = created.body.data as CategoryResponse;
    expect(category).toMatchObject({ name: 'ค่าโฆษณา', sortOrder: 9, isActive: true, isSystem: false });
    expect(category.id).toBeTypeOf('string');

    const renamed = await call(ownerToken, 'patch', `/expense-categories/${category.id}`, { name: 'ค่าการตลาด' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data).toMatchObject({ id: category.id, name: 'ค่าการตลาด', isActive: true });

    const deactivated = await call(ownerToken, 'patch', `/expense-categories/${category.id}`, { isActive: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data).toMatchObject({ id: category.id, name: 'ค่าการตลาด', isActive: false });

    const listed = (await call(ownerToken, 'get', '/expense-categories')).body.data as CategoryResponse[];
    expect(listed.find((row) => row.id === category.id)).toMatchObject({ isActive: false });

    for (const name of ['', 'ก'.repeat(101)]) {
      const rejected = await call(ownerToken, 'post', '/expense-categories', { name });
      expect(rejected.status).toBe(400);
      expect(rejected.body.code).toBe('VALIDATION_ERROR');
    }
  });

  it('AC 5: refuses to rename, deactivate or delete the system category', async () => {
    const systemId = await categoryId(SYSTEM_CATEGORY);
    const before = await categoryRow(systemId);

    for (const [method, body] of [
      ['patch', { name: 'x' }],
      ['patch', { isActive: false }],
      ['delete', { pin: '1234' }],
    ] as const) {
      const response = await call(ownerToken, method, `/expense-categories/${systemId}`, body);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('SYSTEM_CATEGORY');
    }
    expect(await categoryRow(systemId)).toEqual(before);
  });

  it('AC 15: delete with a PIN soft-deletes the category, keeps its expenses, ends its open template and writes one audit row', async () => {
    const repairId = await categoryId('ค่าซ่อม');
    const first = await createExpense(repairId, '1500.00', '2026-11-10');
    const second = await createExpense(repairId, '800.00', '2026-11-20');
    const openTemplate = await insertTemplate(repairId, 'ค่าบำรุงแอร์', '2026-01-01', null);
    const endedTemplate = await insertTemplate(repairId, 'ค่าซ่อมตู้แช่', '2026-01-01', '2026-10-31');

    const wrong = await call(ownerToken, 'delete', `/expense-categories/${repairId}`, { pin: '9999' });
    expect(wrong.status).toBe(422);
    expect(wrong.body.code).toBe('PIN_INVALID');
    expect(await categoryRow(repairId)).toMatchObject({ deleted_at: null, deleted_by: null });
    expect(await templateUntil(openTemplate)).toBeNull();
    expect(await auditRows(repairId)).toEqual([]);

    const deleted = await call(ownerToken, 'delete', `/expense-categories/${repairId}`, { pin: '1234' });
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toEqual({ ok: true });
    const row = await categoryRow(repairId);
    expect(row.deleted_at).not.toBeNull();
    expect(row.deleted_by).toBe(ownerId);

    const listed = (await call(ownerToken, 'get', '/expense-categories')).body.data as CategoryResponse[];
    expect(listed.map((category) => category.name)).not.toContain('ค่าซ่อม');

    const month = await call(ownerToken, 'get', '/expenses?month=2026-11');
    expect(month.status).toBe(200);
    const manualRows = (month.body.data as Array<Record<string, unknown>>).filter((r) => r.source === 'manual');
    expect(manualRows.map((r) => r.sourceRef).sort()).toEqual([first, second].sort());
    for (const manual of manualRows) {
      expect(manual).toMatchObject({ categoryId: repairId, categoryName: 'ค่าซ่อม', categoryDeleted: true });
    }

    const today = businessDate(new Date(), '06:00:00');
    expect(await templateUntil(openTemplate)).toBe(today);
    expect(await templateUntil(endedTemplate)).toBe('2026-10-31');

    const audits = await auditRows(repairId);
    expect(audits).toHaveLength(1);
    const audit = audits[0];
    assert(audit, 'one audit row');
    expect(audit.action).toBe('UPDATE');
    expect(audit.changed_fields.deleted_at?.from).toBeNull();
    expect(audit.changed_fields.deleted_at?.to).toBeTypeOf('string');
    expect(audit.changed_fields.approved_by).toEqual({ from: null, to: ownerId });
  });

  it('AC 16: Manager and Staff get 403 on every category route; Owner gets 404 on a random or malformed id', async () => {
    const someId = await categoryId('ค่าเช่า');
    const routes: Array<[Method, string, object | undefined]> = [
      ['get', '/expense-categories', undefined],
      ['post', '/expense-categories', { name: 'ค่าโฆษณา' }],
      ['patch', `/expense-categories/${someId}`, { name: 'ค่าเช่าร้าน' }],
      ['delete', `/expense-categories/${someId}`, { pin: '1234' }],
    ];
    for (const token of [managerToken, staffToken]) {
      for (const [method, url, body] of routes) {
        const response = await call(token, method, url, body);
        expect(response.status, `${method} ${url}`).toBe(403);
        expect(response.body.code).toBe('FORBIDDEN');
      }
    }

    for (const id of [UNKNOWN, 'abc']) {
      const patched = await call(ownerToken, 'patch', `/expense-categories/${id}`, { name: 'ค่าเช่าร้าน' });
      expect(patched.status).toBe(404);
      expect(patched.body.code).toBe('NOT_FOUND');
      const deleted = await call(ownerToken, 'delete', `/expense-categories/${id}`, { pin: '1234' });
      expect(deleted.status).toBe(404);
      expect(deleted.body.code).toBe('NOT_FOUND');
    }
  });

  async function call(token: string, method: Method | 'put', url: string, body?: object): Promise<request.Response> {
    const pending = request(app.getHttpServer())[method](`/api${url}`).set({ Authorization: `Bearer ${token}` });
    if (body === undefined) return await pending;
    return await pending.send(body);
  }

  async function createExpense(category: string, amount: string, incurredOn: string): Promise<string> {
    const response = await call(ownerToken, 'post', '/expenses', { categoryId: category, amount, incurredOn, note: null });
    expect(response.status).toBe(201);
    return response.body.data.sourceRef as string;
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

  async function categoryRow(
    id: string,
  ): Promise<{ name: string; is_active: boolean; deleted_at: Date | null; deleted_by: string | null }> {
    const rows: Array<{ name: string; is_active: boolean; deleted_at: Date | null; deleted_by: string | null }> =
      await dataSource.query(`SELECT name, is_active, deleted_at, deleted_by FROM expense_category WHERE id = $1`, [id]);
    const row = rows[0];
    assert(row, 'category row exists');
    return row;
  }

  async function insertTemplate(category: string, name: string, from: string, until: string | null): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO recurring_expense (category_id, name, amount, active_from, active_until)
       VALUES ($1, $2, 1200.00, $3, $4) RETURNING id`,
      [category, name, from, until],
    );
    const id = rows[0]?.id;
    assert(id, 'template inserted');
    return id;
  }

  async function templateUntil(id: string): Promise<string | null> {
    const rows: Array<{ until: string | null }> = await dataSource.query(
      `SELECT active_until::text AS until FROM recurring_expense WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    assert(row, 'template row exists');
    return row.until;
  }

  async function auditRows(
    entityId: string,
  ): Promise<Array<{ action: string; changed_fields: Record<string, { from: unknown; to: unknown } | undefined> }>> {
    return dataSource.query(
      `SELECT action, changed_fields FROM audit_log WHERE entity = 'expense_category' AND entity_id = $1`,
      [entityId],
    );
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
