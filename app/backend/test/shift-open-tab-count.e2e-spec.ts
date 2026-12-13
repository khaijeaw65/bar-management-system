import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { Clock } from '../src/common/clock.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { migrations } from '../src/providers/database/migrations.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

// BRIEF-133 — the close stores the carried-over table count (DR-065), AC 1–3.

type Method = 'get' | 'post';
type VisitState = 'open' | 'active' | 'closed';

interface ColumnRow {
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

function bkk(local: string): Date {
  return new Date(`${local.replace(' ', 'T')}:00+07:00`);
}

/** Settable Clock, as `shift.e2e-spec.ts`: every service reads `now` from here. */
class TestClock extends Clock {
  private current = bkk('2026-12-09 18:00');

  public now(): Date {
    return new Date(this.current.getTime());
  }

  public set(local: string): void {
    this.current = bkk(local);
  }
}

describe('Shift open-tab count (e2e, BRIEF-133)', () => {
  const clock = new TestClock();
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await app.listen(0, '127.0.0.1');
    dataSource = app.get(DataSource);
    await app.get(RedisService).client.flushdb();
    await clearStaffAndVenue(dataSource);
    ownerToken = (await staffSession(app, await insertStaff(dataSource, 'เจ้าของร้าน', 'เจ้าของ'))).accessToken;
    managerToken = (await staffSession(app, await insertStaff(dataSource, 'บีม', 'ผู้จัดการ'))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  describe('AC 1: migration', () => {
    it('adds open_tab_count nullable with existing rows NULL; down drops it; up brings it back; nothing else changes', async () => {
      // Found through the registry, so a missing or unregistered migration fails on this assertion.
      const ShiftOpenTabCount = migrations.find((registered) => registered.name === 'ShiftOpenTabCount1764400000000');
      assert(ShiftOpenTabCount, 'ShiftOpenTabCount1764400000000 is registered in migrations.ts');
      const migration = new ShiftOpenTabCount();

      clock.set('2026-12-01 18:00');
      await openShift();
      clock.set('2026-12-01 23:00');
      await close().expect(200);
      clock.set('2026-12-02 18:00');
      await openShift();
      clock.set('2026-12-02 23:00');
      await close().expect(200);

      const otherColumns = await columnsOtherThanCount();
      const otherValues = await rowValuesOtherThanCount();
      expect(otherValues).toHaveLength(2);
      expect(await countColumn()).toEqual({
        column_name: 'open_tab_count',
        data_type: 'integer',
        is_nullable: 'YES',
        column_default: null,
      });

      const runner = dataSource.createQueryRunner();
      try {
        await migration.down(runner);
        expect(await countColumn()).toBeUndefined();
        expect(await columnsOtherThanCount()).toEqual(otherColumns);
        expect(await rowValuesOtherThanCount()).toEqual(otherValues);
      } finally {
        if ((await countColumn()) === undefined) await migration.up(runner);
        await runner.release();
      }

      expect(await countColumn()).toEqual({
        column_name: 'open_tab_count',
        data_type: 'integer',
        is_nullable: 'YES',
        column_default: null,
      });
      expect(await dataSource.query(`SELECT open_tab_count FROM shift`)).toEqual([
        { open_tab_count: null },
        { open_tab_count: null },
      ]);
      expect(await columnsOtherThanCount()).toEqual(otherColumns);
      expect(await rowValuesOtherThanCount()).toEqual(otherValues);
    });
  });

  describe('AC 2: the close stores the live-visit count', () => {
    let shiftA = '';
    let shiftB = '';
    let shiftC = '';
    const visits = { c3: '', c4: '' };

    it('a close with C3 open, C4 active and C1 closed answers and stores 2; detail and list carry 2', async () => {
      await dataSource.query(`DELETE FROM visit WHERE state IN ('open', 'active', 'idle')`);
      clock.set('2026-12-09 18:00');
      shiftA = await openShift();
      await insertVisit('C1', 'closed', bkk('2026-12-09 17:00'));
      visits.c3 = await insertVisit('C3', 'open', bkk('2026-12-09 19:00'));
      visits.c4 = await insertVisit('C4', 'active', bkk('2026-12-09 18:30'));

      clock.set('2026-12-10 02:10');
      const closed = (await close().expect(200)).body.data;
      expect(closed.openTabCount).toBe(2);
      expect(closed.shift).toMatchObject({ id: shiftA, status: 'closed' });
      expect(await storedCount(shiftA)).toBe(2);

      const detail = (await asOwner('get', `/shifts/${shiftA}`).expect(200)).body.data;
      expect(detail.openTabCount).toBe(2);
      expect(await listCounts('2026-12-09', '2026-12-09')).toEqual({ [shiftA]: 2 });
    });

    it('a close with no live visit stores 0', async () => {
      await closeVisitsBySql([visits.c3, visits.c4]);
      clock.set('2026-12-10 18:00');
      shiftB = await openShift();
      clock.set('2026-12-10 23:00');
      const closed = (await close().expect(200)).body.data;
      expect(closed.openTabCount).toBe(0);
      expect(await storedCount(shiftB)).toBe(0);
      expect((await asOwner('get', `/shifts/${shiftB}`).expect(200)).body.data.openTabCount).toBe(0);
    });

    it('an open shift carries null in the detail and the list', async () => {
      clock.set('2026-12-11 18:00');
      shiftC = await openShift();
      clock.set('2026-12-11 19:00');
      expect((await asOwner('get', `/shifts/${shiftC}`).expect(200)).body.data.openTabCount).toBeNull();
      expect(await listCounts('2026-12-09', '2026-12-11')).toEqual({ [shiftA]: 2, [shiftB]: 0, [shiftC]: null });
    });

    it('a row closed before the migration (open_tab_count NULL) carries null', async () => {
      // Closed first, so AC 3 never inherits an open shift from a failing assertion here.
      clock.set('2026-12-11 23:00');
      await close().expect(200);
      await dataSource.query(`UPDATE shift SET open_tab_count = NULL WHERE id = $1`, [shiftB]);
      expect((await asOwner('get', `/shifts/${shiftB}`).expect(200)).body.data.openTabCount).toBeNull();
      expect(await listCounts('2026-12-09', '2026-12-11')).toEqual({ [shiftA]: 2, [shiftB]: null, [shiftC]: 0 });
    });
  });

  describe('AC 3: the close racing a visit close (3×)', () => {
    it('both 200; C3 closed; the answered count equals the stored count and is 1 or 2', async () => {
      await dataSource.query(`DELETE FROM visit WHERE state IN ('open', 'active', 'idle')`);
      await insertVisit('C4', 'active', bkk('2026-12-12 17:00'));
      for (const day of ['13', '14', '15']) {
        clock.set(`2026-12-${day} 18:00`);
        const shiftId = await openShift();
        const c3 = await insertVisit('C3', 'open', bkk(`2026-12-${day} 19:00`));
        clock.set(`2026-12-${day} 23:00`);

        const [shiftClose, visitClose] = await Promise.all([close(), asManager('post', `/visits/${c3}/close`)]);
        expect([shiftClose.status, visitClose.status]).toEqual([200, 200]);
        expect(await visitState(c3)).toBe('closed');
        const answered = shiftClose.body.data.openTabCount as number;
        expect(answered).toBe(await storedCount(shiftId));
        expect([1, 2]).toContain(answered);
      }
    });
  });

  async function openShift(): Promise<string> {
    const opened = await asManager('post', '/shifts').send({}).expect(201);
    return opened.body.data.id as string;
  }

  function close(): request.Test {
    return asManager('post', '/shifts/current/close');
  }

  async function insertVisit(label: string, state: VisitState, openedAt: Date): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO visit (table_seat_id, state, opened_at, closed_at)
       SELECT id, $2::visit_state, $3, CASE WHEN $2 = 'closed' THEN $3::timestamptz END FROM table_seat WHERE label = $1
       RETURNING id`,
      [label, state, openedAt],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error(`visit on ${label} not inserted`);
    return id;
  }

  async function closeVisitsBySql(ids: string[]): Promise<void> {
    await dataSource.query(`UPDATE visit SET state = 'closed', closed_at = now() WHERE id = ANY($1::uuid[])`, [ids]);
  }

  async function visitState(id: string): Promise<string> {
    const rows: Array<{ state: string }> = await dataSource.query(`SELECT state FROM visit WHERE id = $1`, [id]);
    return present(rows[0]).state;
  }

  async function storedCount(shiftId: string): Promise<number | null> {
    const rows: Array<{ open_tab_count: number | null }> = await dataSource.query(
      `SELECT open_tab_count FROM shift WHERE id = $1`,
      [shiftId],
    );
    return present(rows[0]).open_tab_count;
  }

  async function listCounts(from: string, to: string): Promise<Record<string, number | null>> {
    const list = (await asOwner('get', `/shifts?from=${from}&to=${to}`).expect(200)).body.data;
    const items = list.items as Array<{ id: string; openTabCount: number | null }>;
    return Object.fromEntries(items.map((item) => [item.id, item.openTabCount]));
  }

  async function countColumn(): Promise<ColumnRow | undefined> {
    const rows: ColumnRow[] = await dataSource.query(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'shift' AND column_name = 'open_tab_count'`,
    );
    return rows[0];
  }

  async function columnsOtherThanCount(): Promise<ColumnRow[]> {
    return dataSource.query(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'shift' AND column_name <> 'open_tab_count'
       ORDER BY column_name`,
    );
  }

  async function rowValuesOtherThanCount(): Promise<unknown[]> {
    const rows: Array<{ row: unknown }> = await dataSource.query(
      `SELECT to_jsonb(s) - 'open_tab_count' AS row FROM shift s ORDER BY s.id`,
    );
    return rows.map((entry) => entry.row);
  }

  function present<T>(value: T | undefined): T {
    if (value === undefined) throw new Error('expected a row');
    return value;
  }

  function as(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }

  function asOwner(method: Method, path: string): request.Test {
    return as(ownerToken, method, path);
  }

  function asManager(method: Method, path: string): request.Test {
    return as(managerToken, method, path);
  }
});
