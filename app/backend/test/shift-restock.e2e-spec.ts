import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { Clock } from '../src/common/clock.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

// BRIEF-128 — restock checklist at shift close (shift-cash-close S②), AC 1–11.

const MINUTE_MS = 60 * 1000;
const CHECKLIST = '/shifts/current/restock-checklist';
const SHIFT_NOTE = 'ปิดกะ 18:00 · 9 ธ.ค.';
const NOT_FOUND_MESSAGE = 'ไม่พบรายการสต็อก';
const ROUNDS = [1, 2, 3];

type Method = 'get' | 'post' | 'put';
type Body = Record<string, unknown>;

interface RequestRow {
  inventory_item_id: string;
  status: string;
  created_by: string | null;
  notes: string | null;
}

interface ReorderRow {
  inventoryItemId: string;
  request: { requestedAt: string; requestedByName: string | null; note: string | null } | null;
}

interface ListRow {
  id: string;
  averageCost?: string;
}

function bkk(local: string): Date {
  return new Date(`${local.replace(' ', 'T')}:00+07:00`);
}

/** Settable Clock: the shift's `opened_at` (and so the note) comes from here. */
class TestClock extends Clock {
  private current = bkk('2026-12-09 18:00');

  public now(): Date {
    return new Date(this.current.getTime());
  }

  public set(local: string): void {
    this.current = bkk(local);
  }

  public advance(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * MINUTE_MS);
  }
}

// BULLEIT shape (inventory-items.e2e-spec.ts) without opening fields: stock 0 ≤ threshold → low.
function trackedItem(name: string): Body {
  return {
    name,
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700',
    lowStockThreshold: '1400',
    auto86Enabled: true,
    purchaseUnit: 'ลัง',
    unitsPerPurchase: '4200',
  };
}

function untrackedItem(name: string): Body {
  return {
    name,
    category: 'C',
    unit: 'piece',
    containerName: null,
    containerSize: null,
    lowStockThreshold: null,
    auto86Enabled: false,
    purchaseUnit: null,
    unitsPerPurchase: null,
  };
}

describe('Shift restock checklist (e2e, BRIEF-128)', () => {
  const clock = new TestClock();
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerId: string;
  let managerToken: string;
  let cashierToken: string;
  let shiftOnlyToken: string;
  let nobodyToken: string;
  let itemCounter = 0;

  const items = { a: '', b: '', c: '', d: '', e: '', f: '', g: '', x: '' };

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
    managerId = await insertStaff(dataSource, 'บีม', 'ผู้จัดการ');
    managerToken = (await staffSession(app, managerId)).accessToken;
    cashierToken = (await staffSession(app, await insertStaff(dataSource, 'แคชเชียร์', 'พนักงาน'))).accessToken;
    shiftOnlyToken = (await staffSession(app, await shiftOnlyStaff())).accessToken;
    nobodyToken = (await staffSession(app, await insertStaff(dataSource, 'ไม่มีสิทธิ์', null))).accessToken;
    await seedVenue(dataSource);
  });

  afterAll(async () => {
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  it('AC 6: no open shift → 409 NO_OPEN_SHIFT, nothing written', async () => {
    items.g = await createItem(trackedItem(nextName('G')));
    const res = await send(managerToken, { itemIds: [items.g] }).expect(409);
    expect(res.body.code).toBe('NO_OPEN_SHIFT');
    expect(await requestCount()).toBe(0);
  });

  it('AC 1: the manager sends two free items; rows carry the manager and the shift note; reorder lists them', async () => {
    clock.set('2026-12-09 18:00');
    await openShift();
    items.a = await createItem(trackedItem(nextName('A')));
    items.b = await createItem(trackedItem(nextName('B')));

    const res = await send(managerToken, { itemIds: [items.a, items.b] }).expect(200);

    expect(res.body.data).toEqual({ requested: [items.a, items.b], alreadyRequested: [] });
    const rows = await requestRows([items.a, items.b]);
    expect(rows).toEqual(
      [items.a, items.b]
        .map((id) => ({ inventory_item_id: id, status: 'pending', created_by: managerId, notes: SHIFT_NOTE }))
        .sort((x, y) => x.inventory_item_id.localeCompare(y.inventory_item_id)),
    );
    const reorder = await as(ownerToken, 'get', '/purchasing/reorder').expect(200);
    const listed = reorder.body.data.items as ReorderRow[];
    for (const id of [items.a, items.b]) {
      const row = listed.find((item) => item.inventoryItemId === id);
      expect(row?.request).toEqual({ requestedAt: expect.any(String), requestedByName: 'บีม', note: SHIFT_NOTE });
    }
  });

  it('AC 9: GET /inventory/items?status=low — shift:manage only sees rows without cost; nobody gets 3 missing codes', async () => {
    const shiftOnly = await lowList(shiftOnlyToken).expect(200);
    const shiftRows = shiftOnly.body.data as ListRow[];
    expect(shiftRows.map((row) => row.id)).toEqual(expect.arrayContaining([items.a, items.b]));
    expect(shiftRows.every((row) => !('averageCost' in row))).toBe(true);

    const nobody = await lowList(nobodyToken).expect(403);
    expect(nobody.body.code).toBe('FORBIDDEN');
    expect(nobody.body.data).toEqual({ missing: ['inventory:manage', 'inventory:open_container', 'shift:manage'] });

    const manager = await lowList(managerToken).expect(200);
    const managerRows = manager.body.data as ListRow[];
    expect(managerRows.map((row) => row.id)).toEqual(expect.arrayContaining([items.a, items.b]));
    expect(managerRows.every((row) => typeof row.averageCost === 'string')).toBe(true);

    await lowList(cashierToken).expect(200);
  });

  it('AC 2: a repeat skips open items; a mixed body splits; an item with only a fulfilled request is sent again', async () => {
    const repeat = await send(managerToken, { itemIds: [items.a, items.b] }).expect(200);
    expect(repeat.body.data).toEqual({ requested: [], alreadyRequested: [items.a, items.b] });
    expect(await requestCount([items.a, items.b])).toBe(2);

    items.c = await createItem(trackedItem(nextName('C')));
    const mixed = await send(managerToken, { itemIds: [items.c, items.a] }).expect(200);
    expect(mixed.body.data).toEqual({ requested: [items.c], alreadyRequested: [items.a] });
    expect(await requestCount([items.c])).toBe(1);
    expect(await requestCount([items.a])).toBe(1);

    items.d = await createItem(trackedItem(nextName('D')));
    const fulfilledId = await insertRequest(items.d, 'fulfilled');
    const again = await send(managerToken, { itemIds: [items.d] }).expect(200);
    expect(again.body.data).toEqual({ requested: [items.d], alreadyRequested: [] });
    const rows: Array<{ id: string; status: string }> = await dataSource.query(
      `SELECT id, status FROM restock_request WHERE inventory_item_id = $1 ORDER BY created_at, id`,
      [items.d],
    );
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === fulfilledId)?.status).toBe('fulfilled');
    expect(rows.filter((row) => row.id !== fulfilledId).map((row) => row.status)).toEqual(['pending']);
  });

  it('AC 3: an untracked (C) item is requested; an acknowledged request counts as open', async () => {
    items.e = await createItem(untrackedItem(nextName('E')));
    const untracked = await send(managerToken, { itemIds: [items.e] }).expect(200);
    expect(untracked.body.data).toEqual({ requested: [items.e], alreadyRequested: [] });

    items.f = await createItem(trackedItem(nextName('F')));
    await insertRequest(items.f, 'acknowledged');
    const acknowledged = await send(managerToken, { itemIds: [items.f] }).expect(200);
    expect(acknowledged.body.data).toEqual({ requested: [], alreadyRequested: [items.f] });
    expect(await requestCount([items.f])).toBe(1);
  });

  it('AC 4: an archived or unknown item → 404 NOT_FOUND, nothing written (the free item included)', async () => {
    items.x = await createItem(trackedItem(nextName('X')));
    await as(managerToken, 'post', `/inventory/items/${items.x}/archive`).expect(200);

    for (const itemIds of [
      [items.g, items.x],
      [items.g, randomUUID()],
    ]) {
      const res = await send(managerToken, { itemIds }).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
      expect(res.body.message).toBe(NOT_FOUND_MESSAGE);
    }
    expect(await requestCount([items.g, items.x])).toBe(0);
  });

  it('AC 5: bad bodies → 400 VALIDATION_ERROR, nothing written', async () => {
    const before = await requestCount();
    const bodies: Array<Body | undefined> = [
      { itemIds: [] },
      { itemIds: Array.from({ length: 201 }, () => randomUUID()) },
      { itemIds: [items.g, items.g] },
      { itemIds: ['not-a-uuid'] },
      {},
      undefined,
    ];
    for (const body of bodies) {
      const call = as(managerToken, 'post', CHECKLIST);
      const res = await (body === undefined ? call : call.send(body)).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    expect(await requestCount()).toBe(before);
  });

  it('AC 8: a cashier without shift:manage → 403; manager and owner are allowed', async () => {
    const item = await createItem(trackedItem(nextName('K')));
    await send(cashierToken, { itemIds: [item] }).expect(403);
    expect(await requestCount([item])).toBe(0);

    const owner = await send(ownerToken, { itemIds: [item] }).expect(200);
    expect(owner.body.data).toEqual({ requested: [item], alreadyRequested: [] });
    const manager = await send(managerToken, { itemIds: [item] }).expect(200);
    expect(manager.body.data).toEqual({ requested: [], alreadyRequested: [item] });
  });

  it('AC 7: two checklist calls at once on the same item → one open row, one requested, one already requested (3×)', async () => {
    for (const round of ROUNDS) {
      const item = await createItem(trackedItem(nextName(`H${round}`)));
      const answers = await Promise.all([
        send(managerToken, { itemIds: [item] }),
        send(ownerToken, { itemIds: [item] }),
      ]);
      expect(answers.map((res) => res.status)).toEqual([200, 200]);
      expect(await openCount(item)).toBe(1);
      const bodies = answers.map((res) => res.body.data as { requested: string[]; alreadyRequested: string[] });
      expect(bodies.filter((body) => body.requested.includes(item))).toHaveLength(1);
      expect(bodies.filter((body) => body.alreadyRequested.includes(item))).toHaveLength(1);
    }
  });

  it('AC 10: a checklist [I2, I1] and a stock count submit on [I1, I2] at once → both succeed, no deadlock (3×)', async () => {
    for (const round of ROUNDS) {
      const [first, second] = [
        await createItem(trackedItem(nextName(`I${round}a`))),
        await createItem(trackedItem(nextName(`I${round}b`))),
      ].sort();
      if (!first || !second) throw new Error('two items expected');
      await as(managerToken, 'put', '/inventory/counts/current')
        .send({
          lines: [
            { inventoryItemId: first, countedQty: '0' },
            { inventoryItemId: second, countedQty: '0' },
          ],
        })
        .expect(200);

      const [checklist, submit] = await Promise.all([
        send(managerToken, { itemIds: [second, first] }),
        as(ownerToken, 'post', '/inventory/counts/current/submit'),
      ]);

      expect([checklist.status, submit.status]).toEqual([200, 200]);
      expect(await openCount(first)).toBe(1);
      expect(await openCount(second)).toBe(1);
      await as(managerToken, 'post', `/inventory/counts/${submit.body.data.id as string}/confirm`).expect(200);
    }
  });

  it('AC 11: a checklist [J] and a close at once → close 200; the checklist is 200 with a row or 409 with none (3×)', async () => {
    for (const round of ROUNDS) {
      const item = await createItem(trackedItem(nextName(`J${round}`)));
      clock.advance(30);

      const [checklist, close] = await Promise.all([
        send(managerToken, { itemIds: [item] }),
        as(ownerToken, 'post', '/shifts/current/close'),
      ]);

      expect(close.status).toBe(200);
      expect([200, 409]).toContain(checklist.status);
      if (checklist.status === 200) expect(await openCount(item)).toBe(1);
      if (checklist.status === 409) {
        expect(checklist.body.code).toBe('NO_OPEN_SHIFT');
        expect(await requestCount([item])).toBe(0);
      }
      clock.advance(30);
      await openShift();
    }
  });

  async function shiftOnlyStaff(): Promise<string> {
    const staffId = await insertStaff(dataSource, 'คุมกะอย่างเดียว', null);
    const policy: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO policy (name) VALUES ('คุมกะ') RETURNING id`,
    );
    await dataSource.query(
      `INSERT INTO policy_permission (policy_id, permission_id)
       SELECT $1, id FROM permission WHERE resource = 'shift' AND action = 'manage'`,
      [policy[0]?.id],
    );
    await dataSource.query(`INSERT INTO user_policy (user_id, policy_id) VALUES ($1, $2)`, [staffId, policy[0]?.id]);
    return staffId;
  }

  async function openShift(): Promise<string> {
    const opened = await as(managerToken, 'post', '/shifts').send({}).expect(201);
    return opened.body.data.id as string;
  }

  function nextName(label: string): string {
    itemCounter += 1;
    return `Restock ${label} ${itemCounter}`;
  }

  async function createItem(body: Body): Promise<string> {
    const res = await as(managerToken, 'post', '/inventory/items').send(body).expect(201);
    return res.body.data.id as string;
  }

  async function insertRequest(itemId: string, status: 'fulfilled' | 'acknowledged'): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO restock_request (inventory_item_id, status, notes) VALUES ($1, $2, 'ก่อนหน้า') RETURNING id`,
      [itemId, status],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error('restock_request insert failed');
    return id;
  }

  async function requestRows(itemIds: string[]): Promise<RequestRow[]> {
    return await dataSource.query(
      `SELECT inventory_item_id, status, created_by, notes FROM restock_request
       WHERE inventory_item_id = ANY($1::uuid[]) ORDER BY inventory_item_id`,
      [itemIds],
    );
  }

  async function requestCount(itemIds?: string[]): Promise<number> {
    if (!itemIds) return await scalar(`SELECT count(*)::int AS n FROM restock_request`, []);
    return await scalar(`SELECT count(*)::int AS n FROM restock_request WHERE inventory_item_id = ANY($1::uuid[])`, [
      itemIds,
    ]);
  }

  async function openCount(itemId: string): Promise<number> {
    return await scalar(
      `SELECT count(*)::int AS n FROM restock_request
       WHERE inventory_item_id = $1 AND status IN ('pending', 'acknowledged')`,
      [itemId],
    );
  }

  async function scalar(sql: string, params: unknown[]): Promise<number> {
    const rows: Array<{ n: number }> = await dataSource.query(sql, params);
    const row = rows[0];
    if (!row) throw new Error('expected a row');
    return row.n;
  }

  function send(token: string, body: Body): request.Test {
    return as(token, 'post', CHECKLIST).send(body);
  }

  function lowList(token: string): request.Test {
    return as(token, 'get', '/inventory/items?status=low');
  }

  function as(token: string, method: Method, path: string): request.Test {
    return request(app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${token}` });
  }
});
