import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { MigrationInterface } from 'typeorm';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { DEFAULT_POLICY_IDS } from '../src/modules/iam/domain/default-groups.js';
import { migrations } from '../src/providers/database/migrations.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const FINANCE_TABLES = ['expense', 'expense_category', 'recurring_expense'];

const FINANCE_TRIGGERS = [
  'trg_expense_category_updated_at',
  'trg_expense_updated_at',
  'trg_recurring_expense_updated_at',
];

const SEEDED_CATEGORIES = [
  { name: 'ค่าเช่า', sort_order: 1, is_system: false, is_active: true },
  { name: 'ค่าแรง', sort_order: 2, is_system: false, is_active: true },
  { name: 'ค่าน้ำค่าไฟ', sort_order: 3, is_system: false, is_active: true },
  { name: 'ค่านักดนตรี', sort_order: 4, is_system: false, is_active: true },
  { name: 'ค่าซ่อม', sort_order: 5, is_system: false, is_active: true },
  { name: 'วัตถุดิบไม่นับสต็อก', sort_order: 6, is_system: true, is_active: true },
  { name: 'อื่นๆ', sort_order: 7, is_system: false, is_active: true },
  { name: 'ค่านักดนตรี (อีเวนต์)', sort_order: 8, is_system: true, is_active: true },
];

describe('Finance schema migration (e2e, BRIEF-122 AC 1-2)', () => {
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
    await clearFinanceIfPresent();
    await app.close();
  });

  beforeEach(async () => {
    await clearFinanceIfPresent();
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Mint', 'ผู้จัดการ');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    managerToken = (await staffSession(app, managerId)).accessToken;
  });

  it('AC 1: creates the 3 tables with soft-delete columns, the incurred index, 3 triggers and the 7 seeded categories', async () => {
    await expectFinanceSchemaPresent();
  });

  it('AC 1: down removes the tables, the permission and its grant; up restores everything', async () => {
    const financeCore = registeredMigration('FinanceCore1764300000000');
    // The performer category lives in expense_category, so it goes down first and comes back last.
    const performerCategory = registeredMigration('FinanceEventPerformerCategory1764600000000');
    const runner = dataSource.createQueryRunner();
    try {
      await performerCategory.down(runner);
      await financeCore.down(runner);
      expect(await existingTables()).toEqual([]);
      expect(await incurredIndex()).toEqual([]);
      expect(await existingTriggers()).toEqual([]);
      expect(await financePermissionCodes()).toEqual([]);
      expect(await financeGrants()).toEqual([]);
    } finally {
      await financeCore.up(runner);
      await performerCategory.up(runner);
      await runner.release();
    }

    await expectFinanceSchemaPresent();
  });

  it('AC 2: grants finance:manage to the Owner policy only; Owner lists it, Manager does not', async () => {
    expect(await financeGrants()).toEqual([{ policy_id: DEFAULT_POLICY_IDS.all, code: 'finance:manage' }]);

    const owner = await myPermissions(ownerToken);
    expect(owner).toContain('finance:manage');
    const manager = await myPermissions(managerToken);
    expect(manager).not.toContain('finance:manage');
  });

  async function expectFinanceSchemaPresent(): Promise<void> {
    expect(await existingTables()).toEqual(FINANCE_TABLES);
    expect(await softDeleteColumns()).toEqual([
      { table_name: 'expense', column_name: 'deleted_at' },
      { table_name: 'expense', column_name: 'deleted_by' },
      { table_name: 'expense_category', column_name: 'deleted_at' },
      { table_name: 'expense_category', column_name: 'deleted_by' },
    ]);
    expect(await incurredIndex()).toEqual(['idx_expense_incurred']);
    expect(await existingTriggers()).toEqual(FINANCE_TRIGGERS);
    const categories: Array<{ name: string; sort_order: number; is_system: boolean; is_active: boolean }> =
      await dataSource.query(
        `SELECT name, sort_order, is_system, is_active FROM expense_category ORDER BY sort_order`,
      );
    expect(categories).toEqual(SEEDED_CATEGORIES);
  }

  async function myPermissions(token: string): Promise<string[]> {
    const response = await request(app.getHttpServer())
      .get('/api/me/permissions')
      .set({ Authorization: `Bearer ${token}` })
      .expect(200);
    return response.body.data.permissions as string[];
  }

  async function existingTables(): Promise<string[]> {
    const rows: Array<{ table_name: string }> = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name`,
      [FINANCE_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  async function softDeleteColumns(): Promise<Array<{ table_name: string; column_name: string }>> {
    return dataSource.query(
      `SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
          AND column_name IN ('deleted_at', 'deleted_by')
        ORDER BY table_name, column_name`,
      [FINANCE_TABLES],
    );
  }

  async function incurredIndex(): Promise<string[]> {
    const rows: Array<{ indexname: string }> = await dataSource.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_expense_incurred'`,
    );
    return rows.map((row) => row.indexname);
  }

  async function existingTriggers(): Promise<string[]> {
    const rows: Array<{ tgname: string }> = await dataSource.query(
      `SELECT tgname FROM pg_trigger
        WHERE NOT tgisinternal AND tgname = ANY($1::text[])
        ORDER BY tgname`,
      [FINANCE_TRIGGERS],
    );
    return rows.map((row) => row.tgname);
  }

  async function financePermissionCodes(): Promise<string[]> {
    const rows: Array<{ code: string }> = await dataSource.query(
      `SELECT resource || ':' || action AS code FROM permission WHERE resource = 'finance'`,
    );
    return rows.map((row) => row.code);
  }

  async function financeGrants(): Promise<Array<{ policy_id: string; code: string }>> {
    return dataSource.query(
      `SELECT pp.policy_id, p.resource || ':' || p.action AS code
         FROM policy_permission pp
         JOIN permission p ON p.id = pp.permission_id
        WHERE p.resource = 'finance'
        ORDER BY pp.policy_id`,
    );
  }

  /** The spec's own rows go before clearStaffAndVenue: they point at staff_user through created_by. */
  async function clearFinanceIfPresent(): Promise<void> {
    for (const table of ['expense', 'recurring_expense']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      if (found?.reg) await dataSource.query(`DELETE FROM ${table}`);
    }
    await clearStaffAndVenue(dataSource);
  }
});

/** Found through the registry, so a missing or unregistered migration fails on this assertion. */
function registeredMigration(name: string): MigrationInterface {
  const found = migrations.find((migration) => migration.name === name);
  assert(found, `${name} is registered in migrations.ts`);
  return new found();
}
