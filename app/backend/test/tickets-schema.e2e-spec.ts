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

const TICKET_TABLES = ['ticket', 'ticket_hold'];

type Column = { table_name: string; column_name: string; data_type: string; is_nullable: 'YES' | 'NO' };

const col = (table_name: string, column_name: string, data_type: string, is_nullable: 'YES' | 'NO'): Column => ({
  table_name,
  column_name,
  data_type,
  is_nullable,
});

// docs/schema.sql §14 (:965-996), ordered by table then column name.
const TICKET_COLUMNS: Column[] = [
  col('ticket', 'checked_in_at', 'timestamp with time zone', 'YES'),
  col('ticket', 'checked_in_by', 'uuid', 'YES'),
  col('ticket', 'code_hash', 'character', 'NO'),
  col('ticket', 'event_id', 'uuid', 'NO'),
  col('ticket', 'hold_id', 'uuid', 'NO'),
  col('ticket', 'id', 'uuid', 'NO'),
  col('ticket', 'short_code', 'character', 'NO'),
  col('ticket_hold', 'amount', 'numeric', 'NO'),
  col('ticket_hold', 'buyer_name', 'character varying', 'NO'),
  col('ticket_hold', 'buyer_phone', 'character varying', 'YES'),
  col('ticket_hold', 'consent_at', 'timestamp with time zone', 'NO'),
  col('ticket_hold', 'created_at', 'timestamp with time zone', 'NO'),
  col('ticket_hold', 'created_by', 'uuid', 'YES'),
  col('ticket_hold', 'event_id', 'uuid', 'NO'),
  col('ticket_hold', 'expires_at', 'timestamp with time zone', 'NO'),
  col('ticket_hold', 'id', 'uuid', 'NO'),
  col('ticket_hold', 'paid_at', 'timestamp with time zone', 'YES'),
  col('ticket_hold', 'phone_purge_at', 'timestamp with time zone', 'NO'),
  col('ticket_hold', 'qr_payload', 'text', 'NO'),
  col('ticket_hold', 'qty', 'smallint', 'NO'),
  col('ticket_hold', 'slip_amount', 'numeric', 'YES'),
  col('ticket_hold', 'slip_trans_ref', 'character varying', 'YES'),
  col('ticket_hold', 'status', 'character varying', 'NO'),
  col('ticket_hold', 'unit_price', 'numeric', 'NO'),
  col('ticket_hold', 'updated_at', 'timestamp with time zone', 'NO'),
  col('ticket_hold', 'updated_by', 'uuid', 'YES'),
];

describe('Ticketing schema migration (e2e, BRIEF-140 AC 1-2)', () => {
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
    await clearTicketsIfPresent();
    await app.close();
  });

  beforeEach(async () => {
    await clearTicketsIfPresent();
    await app.get(RedisService).client.flushdb();
  });

  it('AC 1: creates ticket_hold and ticket with the §14 columns, checks, unique keys and one trigger', async () => {
    await expectTicketSchemaPresent();
  });

  it('AC 1: down removes both tables, the permission and its grants; up runs again cleanly', async () => {
    const ticketingCore = registeredMigration('TicketingCore1764500000000');
    const runner = dataSource.createQueryRunner();
    try {
      await ticketingCore.down(runner);
      expect(await existingTables()).toEqual([]);
      expect(await ticketPermissionCodes()).toEqual([]);
      expect(await ticketGrants()).toEqual([]);
    } finally {
      await ticketingCore.up(runner);
      await runner.release();
    }

    await expectTicketSchemaPresent();
    expect(await ticketGrants()).toHaveLength(3);
  });

  it('AC 2: grants ticket:check_in to the Owner, Manager and Staff policies; each lists it', async () => {
    expect(await ticketGrants()).toEqual(
      [DEFAULT_POLICY_IDS.all, DEFAULT_POLICY_IDS.manager, DEFAULT_POLICY_IDS.staff]
        .sort()
        .map((policy_id) => ({ policy_id, code: 'ticket:check_in' })),
    );

    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Mint', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Nan', 'พนักงาน');
    for (const id of [ownerId, managerId, staffId]) {
      const token = (await staffSession(app, id)).accessToken;
      expect(await myPermissions(token)).toContain('ticket:check_in');
    }
  });

  async function expectTicketSchemaPresent(): Promise<void> {
    expect(await existingTables()).toEqual(TICKET_TABLES);
    expect(await columns()).toEqual(TICKET_COLUMNS);
    expect(await checkConstraints()).toEqual(['ticket_hold_qty_check', 'ticket_hold_status_check']);
    expect(await uniqueKeys()).toEqual(['code_hash', 'event_id,short_code']);
    expect(await triggers()).toEqual([{ table: 'ticket_hold', tgname: 'trg_ticket_hold_updated_at' }]);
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
      [TICKET_TABLES],
    );
    return rows.map((row) => row.table_name);
  }

  async function columns(): Promise<Column[]> {
    return dataSource.query(
      `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ANY($1::text[])
        ORDER BY table_name, column_name`,
      [TICKET_TABLES],
    );
  }

  async function checkConstraints(): Promise<string[]> {
    const rows: Array<{ conname: string }> = await dataSource.query(
      `SELECT c.conname FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
        WHERE c.contype = 'c' AND t.relname = ANY($1::text[])
        ORDER BY c.conname`,
      [TICKET_TABLES],
    );
    return rows.map((row) => row.conname);
  }

  /** Each unique key of `ticket`, as its column names joined by commas. */
  async function uniqueKeys(): Promise<string[]> {
    const rows: Array<{ cols: string }> = await dataSource.query(
      `SELECT string_agg(a.attname, ',' ORDER BY a.attname) AS cols
         FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.contype = 'u' AND t.relname = 'ticket'
        GROUP BY c.oid
        ORDER BY cols`,
    );
    return rows.map((row) => row.cols);
  }

  async function triggers(): Promise<Array<{ table: string; tgname: string }>> {
    return dataSource.query(
      `SELECT t.relname AS table, g.tgname FROM pg_trigger g
         JOIN pg_class t ON t.oid = g.tgrelid
        WHERE NOT g.tgisinternal AND t.relname = ANY($1::text[])
        ORDER BY g.tgname`,
      [TICKET_TABLES],
    );
  }

  async function ticketPermissionCodes(): Promise<string[]> {
    const rows: Array<{ code: string }> = await dataSource.query(
      `SELECT resource || ':' || action AS code FROM permission WHERE resource = 'ticket'`,
    );
    return rows.map((row) => row.code);
  }

  async function ticketGrants(): Promise<Array<{ policy_id: string; code: string }>> {
    return dataSource.query(
      `SELECT pp.policy_id, p.resource || ':' || p.action AS code
         FROM policy_permission pp
         JOIN permission p ON p.id = pp.permission_id
        WHERE p.resource = 'ticket'
        ORDER BY pp.policy_id`,
    );
  }

  /** Ticket rows go before clearStaffAndVenue (they point at event); the tables exist only once migrated. */
  async function clearTicketsIfPresent(): Promise<void> {
    for (const table of ['ticket', 'ticket_hold']) {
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
