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
import { openVisit, seatByLabel, variantByName } from './customer-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

type Body = Record<string, unknown>;

interface LedgerRow {
  tx_type: string;
  delta_quantity: string;
  reason: string | null;
  notes: string | null;
  unit_cost_snapshot: string | null;
  reference_type: string | null;
  reference_id: string | null;
  created_by: string | null;
}

const LIME: Body = {
  name: 'Lime',
  category: 'C',
  unit: 'piece',
  containerName: null,
  containerSize: null,
  lowStockThreshold: null,
  auto86Enabled: false,
  purchaseUnit: null,
  unitsPerPurchase: null,
};

function item(name: string): Body {
  return {
    name,
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700',
    lowStockThreshold: '100',
    auto86Enabled: true,
    purchaseUnit: null,
    unitsPerPurchase: null,
    openingQty: '2100',
    openingUnitCost: '1.0000',
  };
}

describe('Stock loss, explanations, adjust and history (e2e, BRIEF-094 AC 12-16, 18)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerId: string;
  let managerToken: string;
  let staffId: string;
  let staffToken: string;
  let beer: { itemId: string; variantId: string };
  let singha: { itemId: string; variantId: string };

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
  });

  /** AC 2 open on Jameson (missing 100) and AC 4 open on Gin (sold beyond); returns the two second opens. */
  async function lossFixture(): Promise<{ jameson: string; gin: string; jamesonOpen: string; ginOpen: string }> {
    const jameson = await createItem(item('Jameson'));
    const gin = await createItem(item('Gin'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await putRecipe(singha.variantId, [{ inventoryItemId: gin, quantity: '50' }]);
    await open(jameson).expect(200);
    await pour('T1', beer.variantId, 12);
    const jamesonOpen = (await open(jameson).expect(200)).body.data.id as string;
    await open(gin).expect(200);
    await pour('T2', singha.variantId, 18);
    const ginOpen = (await open(gin).expect(200)).body.data.id as string;
    return { jameson, gin, jamesonOpen, ginOpen };
  }

  it('AC 12: the loss list is per item, sorted by unaccounted value, with flagged and range filters', async () => {
    const { jameson, gin, jamesonOpen } = await lossFixture();
    await explain(jamesonOpen, { qty: '40', reason: 'spill', note: 'ขวดหล่น' }).expect(201);

    const list = await manager('/api/inventory/loss').expect(200);
    expect(list.body.data).toEqual({
      items: [
        {
          inventoryItemId: jameson,
          name: 'Jameson',
          unit: 'ml',
          opens: 1,
          used: '600.000',
          missing: '100.000',
          explained: '40.000',
          unmetQty: '0.000',
          unaccounted: '60.000',
          unaccountedValue: '60.00',
          flagged: true,
          overThreshold: true,
          soldBeyond: false,
        },
        {
          inventoryItemId: gin,
          name: 'Gin',
          unit: 'ml',
          opens: 1,
          used: '900.000',
          missing: '0.000',
          explained: '0.000',
          unmetQty: '0.000',
          unaccounted: '0.000',
          unaccountedValue: '0.00',
          flagged: true,
          overThreshold: false,
          soldBeyond: true,
        },
      ],
    });

    const flagged = await manager('/api/inventory/loss?flagged=true').expect(200);
    expect(flagged.body.data.items.map((row: { name: string }) => row.name)).toEqual(['Jameson', 'Gin']);

    const outside = await manager('/api/inventory/loss?from=2020-01-01&to=2020-01-07').expect(200);
    expect(outside.body.data).toEqual({ items: [] });
  });

  it('AC 13: the item loss detail lists opens with opener, numbers, flags and explanations', async () => {
    const { jameson, jamesonOpen } = await lossFixture();
    await explain(jamesonOpen, { qty: '40', reason: 'spill', note: 'ขวดหล่น' }).expect(201);

    const detail = await manager(`/api/inventory/items/${jameson}/loss`).expect(200);
    expect(detail.body.data).toEqual({
      item: { id: jameson, name: 'Jameson', unit: 'ml', containerName: 'ขวด', containerSize: '700.000' },
      opens: [
        {
          id: jamesonOpen,
          openedAt: expect.any(String),
          openedBy: { staffId, displayName: 'Staff S' },
          size: '700.000',
          used: '600.000',
          missing: '100.000',
          pct: '14.29',
          overThreshold: true,
          soldBeyond: false,
          explanations: [
            {
              id: expect.any(String),
              qty: '40.000',
              reason: 'spill',
              note: 'ขวดหล่น',
              createdBy: { staffId: managerId, displayName: 'Manager M' },
              createdAt: expect.any(String),
            },
          ],
        },
      ],
      overrides: [],
    });
  });

  it('AC 14: explanations never exceed missing, need a note for other, refuse undone opens and replay by key', async () => {
    const { jameson, jamesonOpen } = await lossFixture();

    const first = await explain(jamesonOpen, { qty: '60', reason: 'spill' }).expect(201);
    expect(first.body.data).toMatchObject({ qty: '60.000', reason: 'spill', note: null });
    expect((await explain(jamesonOpen, { qty: '50', reason: 'spill' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
    expect((await explain(jamesonOpen, { qty: '10', reason: 'other' }).expect(400)).body.code).toBe('VALIDATION_ERROR');

    const tonic = await createItem(item('Tonic'));
    await open(tonic).expect(200);
    const undoneOpen = (await open(tonic).expect(200)).body.data.id as string;
    await request(app.getHttpServer()).delete(`/api/inventory/opens/${undoneOpen}`).set(bearer(staffToken)).expect(200);
    expect((await explain(undoneOpen, { qty: '10', reason: 'spill' }).expect(400)).body.code).toBe('VALIDATION_ERROR');

    const key = randomUUID();
    const once = await explain(jamesonOpen, { qty: '10', reason: 'spill' }, key).expect(201);
    const twice = await explain(jamesonOpen, { qty: '10', reason: 'spill' }, key).expect(201);
    expect(twice.body.data).toEqual(once.body.data);

    expect(await explanationCount(jamesonOpen)).toBe(2);
    expect(await explanationCount(undoneOpen)).toBe(0);
    expect(await onHand(jameson)).toBe('1400.000');
    const list = await manager('/api/inventory/loss').expect(200);
    const row = list.body.data.items.find((entry: { inventoryItemId: string }) => entry.inventoryItemId === jameson);
    expect(row).toMatchObject({ explained: '70.000', unaccounted: '30.000' });
  });

  it('AC 15: adjustments write one row, move stock, replay by clientKey and refuse category C and other without a note', async () => {
    const jameson = await createItem(item('Jameson'));
    const gin = await createItem(item('Gin'));
    const lime = await createItem(LIME);
    const key = randomUUID();
    const body = { direction: 'out', qty: '100', reason: 'expired', note: 'ขวดแตก', clientKey: key };

    const created = await adjust(jameson, body).expect(201);
    expect(created.body.data).toEqual({ transactionId: expect.any(String), quantityOnHand: '2000.000' });
    expect(await adjustmentRows(jameson)).toEqual([
      {
        tx_type: 'adjustment',
        delta_quantity: '-100.000',
        reason: 'expired',
        notes: 'ขวดแตก',
        unit_cost_snapshot: '1.0000',
        reference_type: 'manual',
        reference_id: key,
        created_by: managerId,
      },
    ]);

    const replay = await adjust(jameson, body).expect(201);
    expect(replay.body.data).toEqual(created.body.data);
    expect(await adjustmentRows(jameson)).toHaveLength(1);
    expect((await adjust(jameson, { ...body, qty: '90' }).expect(409)).body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect((await adjust(gin, body).expect(409)).body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const added = await adjust(jameson, { direction: 'in', qty: '50', reason: 'other', note: 'พบของ', clientKey: randomUUID() }).expect(201);
    expect(added.body.data.quantityOnHand).toBe('2050.000');
    expect((await adjust(lime, { direction: 'in', qty: '5', reason: 'spill', clientKey: randomUUID() }).expect(400)).body.code).toBe(
      'VALIDATION_ERROR',
    );
    expect((await adjust(jameson, { direction: 'out', qty: '10', reason: 'other', clientKey: randomUUID() }).expect(400)).body.code).toBe(
      'VALIDATION_ERROR',
    );

    expect(await adjustmentRows(jameson)).toHaveLength(2);
    expect(await adjustmentRows(gin)).toHaveLength(0);
    expect(await adjustmentRows(lime)).toHaveLength(0);
    expect(await onHand(jameson)).toBe('2050.000');
  });

  it('AC 16: history pages 50 rows newest first with a cursor and filters by item and type', async () => {
    const jameson = await createItem(item('Jameson'));
    for (let index = 0; index < 59; index += 1) {
      await adjust(jameson, { direction: 'out', qty: '1', reason: 'spill', clientKey: randomUUID() }).expect(201);
    }

    const page1 = await manager(`/api/inventory/transactions?itemId=${jameson}`).expect(200);
    expect(page1.body.data.items).toHaveLength(50);
    expect(page1.body.data.nextCursor).toEqual(expect.any(String));
    expect(page1.body.data.items[0]).toEqual({
      id: expect.any(String),
      inventoryItemId: jameson,
      itemName: 'Jameson',
      txType: 'adjustment',
      deltaQuantity: '-1.000',
      reason: 'spill',
      note: null,
      unitCostSnapshot: '1.0000',
      referenceType: 'manual',
      referenceId: expect.any(String),
      createdBy: { staffId: managerId, displayName: 'Manager M' },
      createdAt: expect.any(String),
    });

    const page2 = await manager(
      `/api/inventory/transactions?itemId=${jameson}&cursor=${page1.body.data.nextCursor}`,
    ).expect(200);
    expect(page2.body.data.items).toHaveLength(10);
    expect(page2.body.data.nextCursor).toBeNull();
    expect(page2.body.data.items.at(-1)).toMatchObject({ txType: 'opening', deltaQuantity: '2100.000' });
    const ids = [...page1.body.data.items, ...page2.body.data.items].map((row: { id: string }) => row.id);
    expect(new Set(ids).size).toBe(60);

    const typed1 = await manager(`/api/inventory/transactions?itemId=${jameson}&type=adjustment`).expect(200);
    const typed2 = await manager(
      `/api/inventory/transactions?itemId=${jameson}&type=adjustment&cursor=${typed1.body.data.nextCursor}`,
    ).expect(200);
    expect(typed1.body.data.items).toHaveLength(50);
    expect(typed2.body.data.items).toHaveLength(9);
    expect(typed2.body.data.nextCursor).toBeNull();

    expect((await manager('/api/inventory/transactions?cursor=bad').expect(400)).body.code).toBe('VALIDATION_ERROR');
  });

  it('AC 18: a Staff session cannot read loss, explain, adjust or read history', async () => {
    const { jameson, jamesonOpen } = await lossFixture();
    const calls = [
      request(app.getHttpServer()).get('/api/inventory/loss').set(bearer(staffToken)),
      request(app.getHttpServer()).get(`/api/inventory/items/${jameson}/loss`).set(bearer(staffToken)),
      request(app.getHttpServer())
        .post(`/api/inventory/opens/${jamesonOpen}/explanations`)
        .set(bearer(staffToken))
        .send({ qty: '10', reason: 'spill' }),
      request(app.getHttpServer())
        .post(`/api/inventory/items/${jameson}/adjustments`)
        .set(bearer(staffToken))
        .send({ direction: 'out', qty: '1', reason: 'spill', clientKey: randomUUID() }),
      request(app.getHttpServer()).get('/api/inventory/transactions').set(bearer(staffToken)),
    ];
    for (const call of calls) {
      const response = await call.expect(403);
      expect(response.body.code).toBe('FORBIDDEN');
    }
    expect(await explanationCount(jamesonOpen)).toBe(0);
    expect(await adjustmentRows(jameson)).toHaveLength(0);
  });

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function manager(path: string): request.Test {
    return request(app.getHttpServer()).get(path).set(bearer(managerToken));
  }

  function open(itemId: string): request.Test {
    return request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/open`)
      .set(bearer(staffToken))
      .send({ clientKey: randomUUID() });
  }

  function explain(openId: string, body: Body, key?: string): request.Test {
    const req = request(app.getHttpServer())
      .post(`/api/inventory/opens/${openId}/explanations`)
      .set(bearer(managerToken));
    if (key) req.set('Idempotency-Key', key);
    return req.send(body);
  }

  function adjust(itemId: string, body: Body): request.Test {
    return request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/adjustments`)
      .set(bearer(managerToken))
      .send(body);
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

  async function pour(label: string, variantId: string, count: number): Promise<void> {
    const seat = await seatByLabel(dataSource, label);
    const visit = await openVisit(app, staffToken, seat.id).expect(201);
    const visitId = visit.body.data.visit.id as string;
    for (let index = 0; index < count; index += 1) {
      await request(app.getHttpServer())
        .post(`/api/visits/${visitId}/orders`)
        .set(bearer(staffToken))
        .send({ items: [{ variantId, quantity: 1 }] })
        .expect(201);
    }
  }

  async function onHand(itemId: string): Promise<string> {
    const rows: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand::text FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    return rows[0]?.quantity_on_hand ?? '';
  }

  async function explanationCount(openId: string): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(
      `SELECT count(*)::text AS count FROM loss_explanation WHERE container_open_id = $1`,
      [openId],
    );
    return Number(rows[0]?.count);
  }

  async function adjustmentRows(itemId: string): Promise<LedgerRow[]> {
    return await dataSource.query(
      `SELECT tx_type, delta_quantity::text, reason, notes, unit_cost_snapshot::text, reference_type, reference_id, created_by
       FROM inventory_transaction WHERE inventory_item_id = $1 AND tx_type = 'adjustment' ORDER BY created_at, id`,
      [itemId],
    );
  }
});
