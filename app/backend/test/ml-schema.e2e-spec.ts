import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { MigrationInterface } from 'typeorm';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { migrations } from '../src/providers/database/migrations.js';

/** docs/schema.sql §17 — column order as declared. */
const ML_COLUMNS: Record<string, string[]> = {
  ml_anomaly: [
    'id', 'first_run_id', 'kind', 'source_type', 'source_id', 'business_date',
    'facts', 'score', 'status', 'seen_by', 'seen_at', 'created_at',
  ],
  ml_anomaly_staff: ['anomaly_id', 'staff_user_id', 'role'],
  ml_busy_level: ['run_id', 'for_date', 'level'],
  ml_forecast: ['run_id', 'inventory_item_id', 'for_date', 'qty', 'lower', 'upper'],
  ml_item_pair: ['run_id', 'item_a_id', 'item_b_id', 'support', 'confidence', 'lift'],
  ml_model_run: [
    'id', 'model', 'run_date', 'version', 'status', 'served', 'started_at', 'finished_at',
    'period_start', 'period_end', 'metrics', 'baseline_metrics', 'error',
  ],
};
const ML_TABLES = Object.keys(ML_COLUMNS).sort();
const ML_INDEXES = ['idx_ml_anomaly_open', 'idx_ml_anomaly_status', 'uq_ml_run_succeeded'];
/** FK order: children first. */
const CLEANUP_ORDER = ['ml_anomaly_staff', 'ml_anomaly', 'ml_forecast', 'ml_busy_level', 'ml_item_pair', 'ml_model_run'];
const FIXTURE_CATEGORY = 'ML schema e2e fixture';

describe('ML schema migration (e2e, BRIEF-092 AC 1-5)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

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
    await clearMlRows();
    await app.close();
  });

  beforeEach(async () => {
    await clearMlRows();
  });

  it('AC 1: creates the 6 ml_* tables with the §17 columns and the 3 indexes; guest tables are not created', async () => {
    await expectMlSchemaPresent();
    const guestTables: Array<{ table_name: string }> = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name IN ('guest_recommendation', 'customer_flag')`,
    );
    expect(guestTables).toEqual([]);
  });

  it('AC 2: ml_model_run enforces succeeded / failed completeness and one succeeded run per model and day', async () => {
    await expectMlSchemaPresent();
    await expect(insertRun({ status: 'succeeded', served: 'model', finishedAt: false })).rejects.toThrow(/ml_run_succeeded_chk/);
    await expect(insertRun({ status: 'succeeded', served: null, finishedAt: true })).rejects.toThrow(/ml_run_succeeded_chk/);
    await expect(insertRun({ status: 'failed', error: null })).rejects.toThrow(/ml_run_failed_chk/);

    await expect(insertRun({ status: 'failed', error: 'lightgbm crashed' })).resolves.toEqual(expect.any(String));
    await expect(insertRun({ status: 'succeeded', served: 'model', finishedAt: true })).resolves.toEqual(expect.any(String));
    await expect(insertRun({ status: 'succeeded', served: 'baseline', finishedAt: true })).rejects.toThrow(/uq_ml_run_succeeded/);

    const rows: Array<{ status: string }> = await dataSource.query(
      `SELECT status FROM ml_model_run WHERE model = 'forecast' AND run_date = '2026-12-01' ORDER BY status`,
    );
    expect(rows.map((row) => row.status)).toEqual(['failed', 'succeeded']);
  });

  it('AC 3: ml_anomaly enforces the 7 (kind, source_type) pairs, one row per source, and seen completeness', async () => {
    await expectMlSchemaPresent();
    const runId = await insertRun({ status: 'running' });
    const sourceId = '11111111-1111-4111-8111-111111111111';

    await expect(insertAnomaly(runId, 'container_loss', 'shift', sourceId)).rejects.toThrow(/ml_anomaly_kind_source_chk/);
    await expect(insertAnomaly(runId, 'void_comp_spike', 'shift', sourceId)).resolves.toBeUndefined();
    await expect(insertAnomaly(runId, 'void_comp_spike', 'shift', sourceId)).rejects.toThrow(/uq_ml_anomaly_source/);
    await expect(
      dataSource.query(
        `INSERT INTO ml_anomaly (first_run_id, kind, source_type, source_id, business_date, facts, status)
         VALUES ($1, 'container_loss', 'container_open', $2, '2026-12-01', '{}', 'seen')`,
        [runId, sourceId],
      ),
    ).rejects.toThrow(/ml_anomaly_seen_chk/);
  });

  it('AC 4: ml_item_pair rejects a self pair and confidence 1.5; ml_busy_level rejects level 6', async () => {
    await expectMlSchemaPresent();
    const runId = await insertRun({ status: 'running' });
    const [itemA, itemB] = await insertFixtureMenuItems();

    await expect(insertPair(runId, itemA, itemA, '0.5')).rejects.toThrow(/ml_item_pair_check/);
    await expect(insertPair(runId, itemA, itemB, '1.5')).rejects.toThrow(/ml_item_pair_confidence_check/);
    await expect(insertPair(runId, itemA, itemB, '0.5')).resolves.toBeUndefined();
    await expect(
      dataSource.query(`INSERT INTO ml_busy_level (run_id, for_date, level) VALUES ($1, '2026-12-01', 6)`, [runId]),
    ).rejects.toThrow(/ml_busy_level_level_check/);
  });

  it('AC 5: MlInsightCore down removes the 6 tables and 3 indexes; up restores them', async () => {
    const mlInsightCore = registeredMigration('MlInsightCore1764000000000');
    const runner = dataSource.createQueryRunner();
    try {
      await mlInsightCore.down(runner);
      expect(await existingTables()).toEqual([]);
      expect(await existingIndexes()).toEqual([]);
    } finally {
      await mlInsightCore.up(runner);
      await runner.release();
    }
    await expectMlSchemaPresent();
  });

  async function expectMlSchemaPresent(): Promise<void> {
    expect(await existingTables()).toEqual(ML_TABLES);
    const rows: Array<{ table_name: string; column_name: string }> = await dataSource.query(
      `SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name, ordinal_position`,
      [ML_TABLES],
    );
    const columns: Record<string, string[]> = {};
    for (const row of rows) {
      (columns[row.table_name] ??= []).push(row.column_name);
    }
    expect(columns).toEqual(ML_COLUMNS);
    expect(await existingIndexes()).toEqual(ML_INDEXES);
  }

  async function existingTables(): Promise<string[]> {
    const rows: Array<{ table_name: string }> = await dataSource.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name`,
      [ML_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  async function existingIndexes(): Promise<string[]> {
    const rows: Array<{ indexname: string }> = await dataSource.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = ANY($1::text[]) ORDER BY indexname`,
      [ML_INDEXES],
    );
    return rows.map((row) => row.indexname);
  }

  /** Deletes only from ml_* tables that exist: before the migration, or after a failed down, some are absent. */
  async function clearMlRows(): Promise<void> {
    const present = new Set(await existingTables());
    for (const table of CLEANUP_ORDER) {
      if (present.has(table)) await dataSource.query(`DELETE FROM ${table}`);
    }
    await dataSource.query(
      `DELETE FROM menu_item WHERE category_id IN (SELECT id FROM menu_category WHERE name = $1)`,
      [FIXTURE_CATEGORY],
    );
    await dataSource.query(`DELETE FROM menu_category WHERE name = $1`, [FIXTURE_CATEGORY]);
  }

  async function insertRun(run: {
    status: 'running' | 'succeeded' | 'failed';
    served?: 'model' | 'baseline' | null;
    finishedAt?: boolean;
    error?: string | null;
  }): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ml_model_run (model, run_date, version, status, served, finished_at, error)
       VALUES ('forecast', '2026-12-01', 'e2e', $1, $2, CASE WHEN $3 THEN NOW() END, $4)
       RETURNING id`,
      [run.status, run.served ?? null, run.finishedAt === true, run.error ?? null],
    );
    const id = rows[0]?.id;
    assert(id, 'ml_model_run insert returns an id');
    return id;
  }

  async function insertAnomaly(runId: string, kind: string, sourceType: string, sourceId: string): Promise<void> {
    await dataSource.query(
      `INSERT INTO ml_anomaly (first_run_id, kind, source_type, source_id, business_date, facts)
       VALUES ($1, $2, $3, $4, '2026-12-01', '{}')`,
      [runId, kind, sourceType, sourceId],
    );
  }

  async function insertPair(runId: string, itemA: string, itemB: string, confidence: string): Promise<void> {
    await dataSource.query(
      `INSERT INTO ml_item_pair (run_id, item_a_id, item_b_id, support, confidence, lift)
       VALUES ($1, $2, $3, 0.1, $4, 1.2)`,
      [runId, itemA, itemB, confidence],
    );
  }

  async function insertFixtureMenuItems(): Promise<[string, string]> {
    const categories: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO menu_category (name) VALUES ($1) RETURNING id`,
      [FIXTURE_CATEGORY],
    );
    const items: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO menu_item (category_id, name, item_type, kitchen_tag)
       VALUES ($1, 'ML pair A', 'recipe', 'bar'), ($1, 'ML pair B', 'recipe', 'bar')
       RETURNING id`,
      [categories[0]?.id],
    );
    const [itemA, itemB] = items.map((row) => row.id);
    assert(itemA && itemB, 'two fixture menu items inserted');
    return [itemA, itemB];
  }
});

/** Found through the registry, so a missing or unregistered migration fails on this assertion. */
function registeredMigration(name: string): MigrationInterface {
  const found = migrations.find((migration) => migration.name === name);
  assert(found, `${name} is registered in migrations.ts`);
  return new found();
}
