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

const PURCHASING_TABLES = [
  'purchase_order',
  'purchase_order_line',
  'stock_receipt',
  'stock_receipt_line',
  'supplier',
];

const PURCHASING_INDEXES = [
  'idx_po_line_po',
  'idx_po_supplier',
  'idx_receipt_line',
  'idx_receipt_po',
  'idx_receipt_unpaid',
  'uq_supplier_name_active',
];

const PURCHASING_TRIGGERS = [
  'trg_purchase_order_updated_at',
  'trg_stock_receipt_updated_at',
  'trg_supplier_updated_at',
];

const PURCHASING_CONSTRAINTS = [
  'inventory_item_default_supplier_fk',
  'purchase_order_line_po_id_line_no_key',
  'stock_receipt_line_receipt_id_line_no_key',
];

describe('Purchasing schema migration (e2e, BRIEF-091 AC 1-2)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;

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
    await clearPurchasingIfPresent();
    await app.close();
  });

  beforeEach(async () => {
    await clearPurchasingIfPresent();
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Beam');
    accessToken = (await staffSession(app, ownerId)).accessToken;
  });

  it('AC 1: creates the 5 tables (with line_no), 6 indexes, 3 triggers, sequence, and 3 constraints', async () => {
    await expectPurchasingSchemaPresent();
  });

  it('AC 1: down removes all purchasing objects and keeps existing inventory_item rows; up restores them with NULL default_supplier_id', async () => {
    const inserted: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, container_name, container_size, auto_86_enabled, purchase_unit, units_per_purchase)
       VALUES ('Jim Beam', 'A', 'ml', 'ขวด', 700, true, 'ลัง', 8400)
       RETURNING id`,
    );
    const itemId = inserted[0]?.id;
    assert(itemId, 'inventory_item fixture inserted');

    const purchasingCore = registeredMigration('PurchasingCore1763900000000');
    const runner = dataSource.createQueryRunner();
    try {
      await purchasingCore.down(runner);
      expect(await existingTables()).toEqual([]);
      expect(await existingIndexes()).toEqual([]);
      expect(await existingTriggers()).toEqual([]);
      expect(await existingSequences()).toEqual([]);
      expect(await existingConstraints()).toEqual([]);
      expect(await purchasingPermissionCodes()).toEqual([]);

      const itemsAfterDown: Array<{ id: string; name: string }> = await dataSource.query(
        `SELECT id, name FROM inventory_item WHERE id = $1`,
        [itemId],
      );
      expect(itemsAfterDown).toEqual([{ id: itemId, name: 'Jim Beam' }]);
    } finally {
      await purchasingCore.up(runner);
      await runner.release();
    }

    await expectPurchasingSchemaPresent();
    const itemsAfterUp: Array<{ default_supplier_id: string | null }> = await dataSource.query(
      `SELECT default_supplier_id FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    expect(itemsAfterUp).toEqual([{ default_supplier_id: null }]);
  });

  it('AC 2: seeds purchasing:manage for ทั้งหมด and จัดการร้าน only, and lists it in GET /api/me/permissions', async () => {
    const rows: Array<{ policy_id: string; code: string }> = await dataSource.query(
      `SELECT pp.policy_id, p.resource || ':' || p.action AS code
         FROM policy_permission pp
         JOIN permission p ON p.id = pp.permission_id
        WHERE p.resource = 'purchasing'
        ORDER BY pp.policy_id, code`,
    );
    expect(rows).toEqual([
      { policy_id: DEFAULT_POLICY_IDS.all, code: 'purchasing:manage' },
      { policy_id: DEFAULT_POLICY_IDS.manager, code: 'purchasing:manage' },
    ]);

    const response = await request(app.getHttpServer())
      .get('/api/me/permissions')
      .set({ Authorization: `Bearer ${accessToken}` })
      .expect(200);
    expect(response.body.data.permissions).toEqual(expect.arrayContaining(['purchasing:manage']));
  });

  async function expectPurchasingSchemaPresent(): Promise<void> {
    expect(await existingTables()).toEqual(PURCHASING_TABLES);
    expect(await lineNoColumns('purchase_order_line')).toEqual([{ column_name: 'line_no', data_type: 'smallint' }]);
    expect(await lineNoColumns('stock_receipt_line')).toEqual([{ column_name: 'line_no', data_type: 'smallint' }]);
    expect(await existingIndexes()).toEqual(PURCHASING_INDEXES);
    expect(await existingTriggers()).toEqual(PURCHASING_TRIGGERS);
    expect(await existingSequences()).toEqual(['purchase_order_no_seq']);
    expect(await existingConstraints()).toEqual(PURCHASING_CONSTRAINTS);
  }

  async function existingTables(): Promise<string[]> {
    const rows: Array<{ table_name: string }> = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name`,
      [PURCHASING_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  async function lineNoColumns(table: string): Promise<Array<{ column_name: string; data_type: string }>> {
    return dataSource.query(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'line_no'`,
      [table],
    );
  }

  async function existingIndexes(): Promise<string[]> {
    const rows: Array<{ indexname: string }> = await dataSource.query(
      `SELECT indexname FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = ANY($1::text[])
        ORDER BY indexname`,
      [PURCHASING_INDEXES],
    );
    return rows.map((row) => row.indexname);
  }

  async function existingTriggers(): Promise<string[]> {
    const rows: Array<{ tgname: string }> = await dataSource.query(
      `SELECT tgname FROM pg_trigger
        WHERE NOT tgisinternal AND tgname = ANY($1::text[])
        ORDER BY tgname`,
      [PURCHASING_TRIGGERS],
    );
    return rows.map((row) => row.tgname);
  }

  async function existingSequences(): Promise<string[]> {
    const rows: Array<{ relname: string }> = await dataSource.query(
      `SELECT c.relname
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'S' AND c.relname = 'purchase_order_no_seq'`,
    );
    return rows.map((row) => row.relname);
  }

  async function existingConstraints(): Promise<string[]> {
    const rows: Array<{ conname: string }> = await dataSource.query(
      `SELECT conname FROM pg_constraint
        WHERE conname = ANY($1::text[])
        ORDER BY conname`,
      [PURCHASING_CONSTRAINTS],
    );
    return rows.map((row) => row.conname);
  }

  async function purchasingPermissionCodes(): Promise<string[]> {
    const rows: Array<{ code: string }> = await dataSource.query(
      `SELECT resource || ':' || action AS code FROM permission WHERE resource = 'purchasing'`,
    );
    return rows.map((row) => row.code);
  }

  async function clearPurchasingIfPresent(): Promise<void> {
    for (const table of ['stock_receipt_line', 'stock_receipt', 'purchase_order_line', 'purchase_order']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      if (found?.reg) await dataSource.query(`DELETE FROM ${table}`);
    }
    await clearStaffAndVenue(dataSource);
    const [supplierTable]: Array<{ reg: string | null }> = await dataSource.query(
      `SELECT to_regclass('supplier') AS reg`,
    );
    if (supplierTable?.reg) await dataSource.query(`DELETE FROM supplier`);
  }
});

/** Found through the registry, so a missing or unregistered migration fails on this assertion. */
function registeredMigration(name: string): MigrationInterface {
  const found = migrations.find((migration) => migration.name === name);
  assert(found, `${name} is registered in migrations.ts`);
  return new found();
}
