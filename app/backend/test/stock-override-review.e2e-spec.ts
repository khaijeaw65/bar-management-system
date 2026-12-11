import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { variantByName } from './customer-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

type Body = Record<string, unknown>;
type Variant = { itemId: string; variantId: string };
type Claims = Record<'k1' | 'k2' | 'k3', string>;

const OVERRIDES = '/api/inventory/overrides';
const COUNTS = '/api/inventory/counts';

// Helpers copied from test/stock-count.e2e-spec.ts (closures there). Items start at 0 on hand, so a claim creates a row.
function stockItem(name: string, overrides: Body = {}): Body {
  return {
    name,
    category: 'A',
    unit: 'ml',
    containerName: null,
    containerSize: null,
    lowStockThreshold: null,
    auto86Enabled: true,
    purchaseUnit: null,
    unitsPerPurchase: null,
    ...overrides,
  };
}

describe('Stock override review (e2e, BRIEF-108 AC 1-2)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerId: string;
  let staffId: string;
  let managerToken: string;
  let staffToken: string;
  let beer: Variant;
  let singha: Variant;
  let leo: Variant;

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
    // Insert an Owner first so PermissionsGuard enforces permissions.
    await insertStaff(dataSource, 'Owner O', 'เจ้าของ');
    managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    beer = await variantByName(dataSource, 'ช้างดราฟต์');
    singha = await variantByName(dataSource, 'สิงห์ดราฟต์');
    leo = await variantByName(dataSource, 'ลีโอขวด');
  });

  it('AC 1: lists every claim newest first with names, resolution and the unmet value; filters by status; Staff 403', async () => {
    const k = await claims();
    const confirmedAt = await countConfirmedAt();
    const cleared = await clearedAtById();

    const res = await manager(OVERRIDES).expect(200);

    const items = res.body.data.items as Body[];
    expect(items.map((row) => row.inventoryItemId)).toEqual([k.k3, k.k2, k.k1]);
    expect(items[0]).toEqual({
      id: expect.any(String),
      inventoryItemId: k.k3,
      itemName: 'K3',
      unit: 'ml',
      containerName: null,
      containerSize: null,
      menuItemId: leo.itemId,
      staff: { staffId, displayName: 'Staff S' },
      createdAt: expect.any(String),
      systemQty: '0.000',
      claimedQty: null,
      status: 'open',
      unmetQty: null,
      unmetValue: null,
      resolvedByType: null,
      resolvedAt: null,
      clearedAt: cleared.get(items[0]?.id as string) ?? null,
      checkedBy: null,
      checkedAt: null,
      checkNote: null,
    });
    expect(items[1]).toMatchObject({
      itemName: 'K2',
      menuItemId: singha.itemId,
      claimedQty: '300.000',
      status: 'met',
      unmetQty: null,
      unmetValue: null,
      resolvedByType: 'count',
      resolvedAt: confirmedAt,
      clearedAt: cleared.get(items[1]?.id as string) ?? null,
    });
    expect(items[2]).toEqual({
      id: expect.any(String),
      inventoryItemId: k.k1,
      itemName: 'K1',
      unit: 'ml',
      containerName: null,
      containerSize: null,
      menuItemId: beer.itemId,
      staff: { staffId, displayName: 'Staff S' },
      createdAt: expect.any(String),
      systemQty: '0.000',
      claimedQty: '300.000',
      status: 'unmet',
      unmetQty: '150.000',
      unmetValue: '225.00',
      resolvedByType: 'count',
      resolvedAt: confirmedAt,
      clearedAt: cleared.get(items[2]?.id as string) ?? null,
      checkedBy: null,
      checkedAt: null,
      checkNote: null,
    });

    const unmet = await manager(`${OVERRIDES}?status=unmet`).expect(200);
    expect((unmet.body.data.items as Body[]).map((row) => row.inventoryItemId)).toEqual([k.k1]);

    const denied = await request(app.getHttpServer()).get(OVERRIDES).set(bearer(staffToken)).expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');

    const badId = await check('not-a-uuid', { note: 'x' }).expect(404);
    expect(badId.body.code).toBe('NOT_FOUND');
  });

  it('AC 2: check stamps the caller once (idempotent), 404 unknown, 400 long note, 403 Staff; a blank note is null', async () => {
    const k = await claims();
    const k1Row = await rowOf(k.k1);

    const first = await check(k1Row, { note: 'ถังรั่ว' }).expect(200);
    expect(first.body.data).toMatchObject({
      id: k1Row,
      inventoryItemId: k.k1,
      status: 'unmet',
      checkedBy: { staffId: managerId, displayName: 'Manager M' },
      checkedAt: expect.any(String),
      checkNote: 'ถังรั่ว',
    });

    const again = await check(k1Row, { note: 'x' }).expect(200);
    expect(again.body.data.checkedAt).toBe(first.body.data.checkedAt);
    expect(again.body.data.checkNote).toBe('ถังรั่ว');

    const unknown = await check(randomUUID(), { note: 'x' }).expect(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
    expect(unknown.body.message).toBe('ไม่พบรายการนี้');

    const long = await check(await rowOf(k.k2), { note: 'ก'.repeat(501) }).expect(400);
    expect(long.body.code).toBe('VALIDATION_ERROR');

    const denied = await request(app.getHttpServer())
      .post(`${OVERRIDES}/${await rowOf(k.k2)}/check`)
      .set(bearer(staffToken))
      .send({ note: 'x' })
      .expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');

    const blank = await check(await rowOf(k.k3), {}).expect(200);
    expect(blank.body.data).toMatchObject({ checkNote: null, checkedAt: expect.any(String) });

    const list = await manager(OVERRIDES).expect(200);
    const k1 = (list.body.data.items as Body[]).find((row) => row.id === k1Row);
    expect(k1).toMatchObject({
      checkedBy: { staffId: managerId, displayName: 'Manager M' },
      checkedAt: first.body.data.checkedAt,
      checkNote: 'ถังรั่ว',
    });
  });

  /** §6 fixture: K1 claim 300 counted 150 (unmet 150, cost 1.5) · K2 claim 300 counted 300 (met) · K3 claim, no count. */
  async function claims(): Promise<Claims> {
    const k1 = await createItem(stockItem('K1'));
    const k2 = await createItem(stockItem('K2'));
    const k3 = await createItem(stockItem('K3'));
    await putRecipe(beer.variantId, [{ inventoryItemId: k1, quantity: '10' }]);
    await putRecipe(singha.variantId, [{ inventoryItemId: k2, quantity: '10' }]);
    await putRecipe(leo.variantId, [{ inventoryItemId: k3, quantity: '10' }]);
    await override(beer.itemId, '300');
    await override(singha.itemId, '300');
    await override(leo.itemId);
    await countAndConfirm([
      { inventoryItemId: k1, countedQty: '150' },
      { inventoryItemId: k2, countedQty: '300' },
    ]);
    await dataSource.query(`UPDATE inventory_item SET average_cost = 1.5 WHERE id = $1`, [k1]);
    expect(await overrideCount()).toBe(3);
    return { k1, k2, k3 };
  }

  async function countAndConfirm(lines: Array<{ inventoryItemId: string; countedQty: string }>): Promise<void> {
    await request(app.getHttpServer()).put(`${COUNTS}/current`).set(bearer(managerToken)).send({ lines }).expect(200);
    const submitted = await request(app.getHttpServer())
      .post(`${COUNTS}/current/submit`)
      .set(bearer(managerToken))
      .expect(200);
    await request(app.getHttpServer())
      .post(`${COUNTS}/${submitted.body.data.id as string}/confirm`)
      .set(bearer(managerToken))
      .expect(200);
  }

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function manager(path: string): request.Test {
    return request(app.getHttpServer()).get(path).set(bearer(managerToken));
  }

  function check(id: string, body: Body): request.Test {
    return request(app.getHttpServer()).post(`${OVERRIDES}/${id}/check`).set(bearer(managerToken)).send(body);
  }

  async function createItem(body: Body): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/inventory/items')
      .set(bearer(managerToken))
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(201);
    return res.body.data.id as string;
  }

  async function putRecipe(variantId: string, lines: Array<{ inventoryItemId: string; quantity: string }>): Promise<void> {
    await request(app.getHttpServer())
      .put(`/api/menu/variants/${variantId}/ingredients`)
      .set(bearer(managerToken))
      .send({ lines })
      .expect(200);
  }

  async function override(menuItemId: string, claimedQty?: string): Promise<void> {
    const body: Body = claimedQty === undefined ? { menuItemId } : { menuItemId, claimedQty };
    await request(app.getHttpServer()).post(OVERRIDES).set(bearer(staffToken)).send(body).expect(200);
  }

  async function overrideCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*)::text AS count FROM stock_override`);
    return Number(rows[0]?.count);
  }

  async function rowOf(itemId: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `SELECT id FROM stock_override WHERE inventory_item_id = $1`,
      [itemId],
    );
    expect(rows).toHaveLength(1);
    return rows[0]?.id as string;
  }

  async function countConfirmedAt(): Promise<string> {
    const rows: Array<{ confirmed_at: Date }> = await dataSource.query(
      `SELECT confirmed_at FROM stock_count WHERE status = 'confirmed'`,
    );
    expect(rows).toHaveLength(1);
    return (rows[0]?.confirmed_at as Date).toISOString();
  }

  async function clearedAtById(): Promise<Map<string, string>> {
    const rows: Array<{ id: string; cleared_at: Date | null }> = await dataSource.query(
      `SELECT id, cleared_at FROM stock_override`,
    );
    return new Map(rows.flatMap((row) => (row.cleared_at ? [[row.id, row.cleared_at.toISOString()] as const] : [])));
  }
});
