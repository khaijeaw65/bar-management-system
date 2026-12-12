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

const STOCK_TABLES = [
  'container_open',
  'inventory_item',
  'inventory_transaction',
  'loss_explanation',
  'menu_variant_ingredient',
  'restock_request',
  'stock_count',
  'stock_count_line',
  'stock_override',
];

const STOCK_INDEXES = [
  'idx_container_open_item',
  'idx_inv_tx_item',
  'idx_inv_tx_reference',
  'idx_restock_item',
  'idx_restock_status',
  'idx_stock_override_item',
  'uq_inventory_item_name_active',
  'uq_stock_count_one_draft',
];

const STOCK_TRIGGERS = [
  'trg_inventory_item_updated_at',
  'trg_restock_request_updated_at',
  'trg_stock_count_updated_at',
];

describe('Stock schema migration (e2e, BRIEF-085 AC 1-2)', () => {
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
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Owner');
    accessToken = (await staffSession(app, ownerId)).accessToken;
  });

  it('AC 1: creates the 9 stock tables, both enums, the 8 indexes and the 3 updated_at triggers', async () => {
    await expectStockSchemaPresent();
  });

  it('AC 1: down removes all of it; up brings it back and gives an existing venue loss_threshold_pct 10.00', async () => {
    const stockCore = registeredMigration('StockCore1763700000000');
    const purchasingCore = registeredMigration('PurchasingCore1763900000000');
    const mlInsightCore = registeredMigration('MlInsightCore1764000000000');
    const runner = dataSource.createQueryRunner();
    let venueId: string | undefined;
    try {
      await mlInsightCore.down(runner);
      await purchasingCore.down(runner);
      await stockCore.down(runner);
      expect(await existingTables()).toEqual([]);
      expect(await enumNames()).toEqual([]);
      expect(await lossThresholdColumns()).toEqual([]);
      expect(await inventoryPermissionCodes()).toEqual([]);
      const inserted: Array<{ id: string }> = await dataSource.query(
        `INSERT INTO venue (name, slug) VALUES ('Stock down test', 'stock-down-test') RETURNING id`,
      );
      venueId = inserted[0]?.id;
    } finally {
      await stockCore.up(runner);
      await purchasingCore.up(runner);
      await mlInsightCore.up(runner);
      await runner.release();
    }

    const venues: Array<{ loss_threshold_pct: string }> = await dataSource.query(
      `SELECT loss_threshold_pct FROM venue WHERE id = $1`,
      [venueId],
    );
    expect(venues).toEqual([{ loss_threshold_pct: '10.00' }]);
    await expectStockSchemaPresent();
    await dataSource.query(`DELETE FROM venue WHERE id = $1`, [venueId]);
  });

  it('AC 2: seeds inventory:manage for ทั้งหมด + จัดการร้าน and inventory:open_container for all three policies', async () => {
    const rows: Array<{ policy_id: string; code: string }> = await dataSource.query(
      `SELECT pp.policy_id, p.resource || ':' || p.action AS code
         FROM policy_permission pp
         JOIN permission p ON p.id = pp.permission_id
        WHERE p.resource = 'inventory'
        ORDER BY pp.policy_id, code`,
    );
    expect(rows).toEqual([
      { policy_id: DEFAULT_POLICY_IDS.all, code: 'inventory:manage' },
      { policy_id: DEFAULT_POLICY_IDS.all, code: 'inventory:open_container' },
      { policy_id: DEFAULT_POLICY_IDS.manager, code: 'inventory:manage' },
      { policy_id: DEFAULT_POLICY_IDS.manager, code: 'inventory:open_container' },
      { policy_id: DEFAULT_POLICY_IDS.staff, code: 'inventory:open_container' },
    ]);
  });

  it('AC 2: an Owner sees both inventory codes in GET /api/me/permissions', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/me/permissions')
      .set({ Authorization: `Bearer ${accessToken}` })
      .expect(200);
    expect(response.body.data.permissions).toEqual(
      expect.arrayContaining(['inventory:manage', 'inventory:open_container']),
    );
  });

  async function expectStockSchemaPresent(): Promise<void> {
    expect(await existingTables()).toEqual(STOCK_TABLES);
    expect(await enumValues('inv_category')).toEqual(['A', 'B', 'C']);
    expect(await enumValues('inv_tx_type')).toEqual([
      'opening', 'purchase', 'usage', 'cancel', 'waste', 'adjustment', 'count', 'loss',
    ]);
    const indexes: Array<{ indexname: string }> = await dataSource.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = ANY($1::text[]) ORDER BY indexname`,
      [STOCK_INDEXES],
    );
    expect(indexes.map((row) => row.indexname)).toEqual(STOCK_INDEXES);
    const triggers: Array<{ tgname: string }> = await dataSource.query(
      `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgname = ANY($1::text[]) ORDER BY tgname`,
      [STOCK_TRIGGERS],
    );
    expect(triggers.map((row) => row.tgname)).toEqual(STOCK_TRIGGERS);
    expect(await lossThresholdColumns()).toEqual([{ column_default: '10', is_nullable: 'NO', numeric_precision: 5, numeric_scale: 2 }]);
  }

  async function existingTables(): Promise<string[]> {
    const rows: Array<{ table_name: string }> = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name`,
      [STOCK_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  async function enumNames(): Promise<string[]> {
    const rows: Array<{ typname: string }> = await dataSource.query(
      `SELECT typname FROM pg_type WHERE typname IN ('inv_category', 'inv_tx_type') ORDER BY typname`,
    );
    return rows.map((row) => row.typname);
  }

  async function enumValues(type: string): Promise<string[]> {
    const rows: Array<{ enumlabel: string }> = await dataSource.query(
      `SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = $1 ORDER BY e.enumsortorder`,
      [type],
    );
    return rows.map((row) => row.enumlabel);
  }

  function lossThresholdColumns(): Promise<unknown[]> {
    return dataSource.query(
      `SELECT column_default, is_nullable, numeric_precision, numeric_scale
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'venue' AND column_name = 'loss_threshold_pct'`,
    );
  }

  async function inventoryPermissionCodes(): Promise<string[]> {
    const rows: Array<{ code: string }> = await dataSource.query(
      `SELECT resource || ':' || action AS code FROM permission WHERE resource = 'inventory'`,
    );
    return rows.map((row) => row.code);
  }
});

/** Found through the registry, so a missing or unregistered migration fails on this assertion. */
function registeredMigration(name: string): MigrationInterface {
  const found = migrations.find((migration) => migration.name === name);
  assert(found, `${name} is registered in migrations.ts`);
  return new found();
}
