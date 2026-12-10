import './set-auth-env.js';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const KEY_ONE = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b11';
const KEY_TWO = '0c1f6b0a-3e2d-4b7a-9c51-6a0e2f7d3b22';

type Body = Record<string, unknown>;

interface ItemResponse {
  id: string;
  name: string;
  category: string;
  unit: string;
  containerName: string | null;
  containerSize: string | null;
  quantityOnHand: string;
  lowStockThreshold: string | null;
  auto86Enabled: boolean;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  averageCost: string | null;
  isActive: boolean;
  status: string | null;
  createdAt: string;
  updatedAt: string;
}

const BULLEIT: Body = {
  name: 'Bulleit Bourbon',
  category: 'A',
  unit: 'ml',
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: '1400',
  auto86Enabled: true,
  purchaseUnit: 'ลัง',
  unitsPerPurchase: '4200',
  openingQty: '2800',
  openingUnitCost: '1.2857',
};

describe('Inventory items API (e2e, BRIEF-085 AC 3-13)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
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
    await clearStock();
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    // clearStaffAndVenue deletes the stock rows first (BRIEF-085 P-11, Step 2).
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    ownerId = await insertStaff(dataSource, 'Owner');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
  });

  it('AC 3: creates an item with opening stock and exactly one opening transaction by the caller', async () => {
    const response = await post(BULLEIT);
    expect(response.status).toBe(201);
    const item = response.body.data as ItemResponse;
    expect(item).toMatchObject({
      name: 'Bulleit Bourbon',
      category: 'A',
      unit: 'ml',
      containerName: 'ขวด',
      containerSize: '700.000',
      quantityOnHand: '2800.000',
      lowStockThreshold: '1400.000',
      auto86Enabled: true,
      purchaseUnit: 'ลัง',
      unitsPerPurchase: '4200.000',
      averageCost: '1.2857',
      isActive: true,
      status: 'ok',
    });
    expect(await transactions(item.id)).toEqual([
      { tx_type: 'opening', delta_quantity: '2800.000', unit_cost_snapshot: '1.2857', created_by: ownerId },
    ]);
  });

  it('AC 4: without opening fields the item starts at 0, no average cost, status out, no transaction', async () => {
    const response = await post(withoutOpening({ ...BULLEIT, name: 'Jim Beam' }));
    expect(response.status).toBe(201);
    const item = response.body.data as ItemResponse;
    expect(item).toMatchObject({ quantityOnHand: '0.000', averageCost: null, status: 'out' });
    expect(await transactions(item.id)).toEqual([]);
  });

  it('AC 5: the same Idempotency-Key replays, concurrent repeats create one item, another body is refused', async () => {
    const first = await post(BULLEIT, KEY_ONE);
    const replay = await post(BULLEIT, KEY_ONE);
    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.data).toEqual(first.body.data);
    expect(await itemCount('Bulleit Bourbon')).toBe(1);
    expect(await transactions((first.body.data as ItemResponse).id)).toHaveLength(1);

    const second = { ...BULLEIT, name: 'Maker’s Mark' };
    const [a, b] = await Promise.all([post(second, KEY_TWO), post(second, KEY_TWO)]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(b.body.data).toEqual(a.body.data);
    expect(await itemCount('Maker’s Mark')).toBe(1);
    expect(await transactions((a.body.data as ItemResponse).id)).toHaveLength(1);

    const reused = await post({ ...BULLEIT, name: 'Wild Turkey' }, KEY_ONE);
    expect(reused.status).toBe(409);
    expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await itemCount('Wild Turkey')).toBe(0);
  });

  it('AC 6: an active name is taken ignoring case and spaces; an archived name can be reused', async () => {
    await created({ ...BULLEIT, name: 'Jameson' });
    const oldRum = await created({ ...BULLEIT, name: 'Old Rum' });
    await archive(oldRum.id).expect(200);
    const other = await created({ ...BULLEIT, name: 'Chivas' });

    const duplicate = await post({ ...BULLEIT, name: ' jameson ' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('INVENTORY_ITEM_NAME_TAKEN');

    const rename = await patch(other.id, { ...form(other), name: 'JAMESON' });
    expect(rename.status).toBe(409);
    expect(rename.body.code).toBe('INVENTORY_ITEM_NAME_TAKEN');

    const reuse = await post({ ...BULLEIT, name: 'old rum' });
    expect(reuse.status).toBe(201);
  });

  it('AC 7: each P-5 validation rule answers 400 VALIDATION_ERROR and writes nothing', async () => {
    const cases: Array<[string, Body]> = [
      ['1 empty name', { ...BULLEIT, name: '   ' }],
      ['2 container size 0', { ...BULLEIT, containerSize: '0' }],
      ['3 container name without size', { ...BULLEIT, containerSize: null }],
      ['3 container size without name', { ...BULLEIT, containerName: null }],
      ['4 purchase unit without units', { ...BULLEIT, unitsPerPurchase: null }],
      ['4 units without purchase unit', { ...BULLEIT, purchaseUnit: null }],
      ['5 negative threshold', { ...BULLEIT, lowStockThreshold: '-1' }],
      ['6 opening qty without cost', { ...BULLEIT, openingUnitCost: undefined }],
      ['7 cost with opening 0', { ...BULLEIT, openingQty: '0' }],
      ['7 cost with no opening', { ...BULLEIT, openingQty: undefined }],
      ['8 category C with opening', { ...untracked(), openingQty: '10', openingUnitCost: '1.0000' }],
      ['8 category C with threshold', { ...untracked(), lowStockThreshold: '10' }],
      ['8 category C with auto-86', { ...untracked(), auto86Enabled: true }],
    ];
    for (const [label, body] of cases) {
      const response = await post(body);
      expect({ label, status: response.status, code: response.body.code }).toEqual({
        label,
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    expect(await totalItems()).toBe(0);
  });

  it('AC 8: PATCH with the whole form updates the fields, keeps stock and cost, and the trigger sets updatedAt', async () => {
    const item = await created(BULLEIT);
    const response = await patch(item.id, {
      ...form(item),
      name: 'Bulleit Rye',
      lowStockThreshold: '2100',
      containerSize: '750',
    });
    expect(response.status).toBe(200);
    const updated = response.body.data as ItemResponse;
    expect(updated).toMatchObject({
      id: item.id,
      name: 'Bulleit Rye',
      lowStockThreshold: '2100.000',
      containerSize: '750.000',
      quantityOnHand: '2800.000',
      averageCost: '1.2857',
    });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(new Date(updated.createdAt).getTime());
    const stored: Array<{ updated_at: Date }> = await dataSource.query(
      `SELECT updated_at FROM inventory_item WHERE id = $1`,
      [item.id],
    );
    expect(updated.updatedAt).toBe(stored[0]?.updated_at.toISOString());
  });

  it('AC 9: the unit is locked while a recipe line uses the item', async () => {
    const item = await created(BULLEIT);
    const variants: Array<{ id: string }> = await dataSource.query(`SELECT id FROM menu_item_variant LIMIT 1`);
    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used) VALUES ($1, $2, 30)`,
      [variants[0]?.id, item.id],
    );

    const changed = await patch(item.id, { ...form(item), unit: 'piece' });
    expect(changed.status).toBe(409);
    expect(changed.body.code).toBe('INVENTORY_UNIT_IN_USE');

    const same = await patch(item.id, { ...form(item), unit: 'ml' });
    expect(same.status).toBe(200);
  });

  it('AC 10: PATCH on an archived item is refused', async () => {
    const item = await created(BULLEIT);
    await archive(item.id).expect(200);
    const response = await patch(item.id, form(item));
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('INVENTORY_ITEM_ARCHIVED');
  });

  it('AC 11: archive hides the item from the list and is safe to repeat', async () => {
    const item = await created(BULLEIT);
    const first = await archive(item.id).expect(200);
    expect(first.body.data).toMatchObject({ id: item.id, isActive: false });

    const list = await get('/api/inventory/items').expect(200);
    expect((list.body.data as ItemResponse[]).map((row) => row.id)).not.toContain(item.id);

    const again = await archive(item.id).expect(200);
    expect(again.body.data).toEqual(first.body.data);
  });

  it('AC 12: filters by category, low status and name, ordered by name, with status per row', async () => {
    await created({ ...BULLEIT, name: 'Jameson', openingQty: '2100', openingUnitCost: '1.1143' });
    await created({ ...BULLEIT, name: 'Jim Beam', openingQty: '700', openingUnitCost: '0.9000' });
    await created(withoutOpening({ ...BULLEIT, name: 'Chivas' }));
    await created({
      ...withoutOpening(BULLEIT),
      name: 'Syrup',
      category: 'B',
      containerName: null,
      containerSize: null,
      lowStockThreshold: '750',
      auto86Enabled: false,
      openingQty: '500',
      openingUnitCost: '0.0500',
    });
    await created({ ...untracked(), name: 'Lime' });

    const all = await list('');
    expect(all.map((row) => [row.name, row.status])).toEqual([
      ['Chivas', 'out'],
      ['Jameson', 'ok'],
      ['Jim Beam', 'low'],
      ['Lime', null],
      ['Syrup', 'low'],
    ]);
    expect((await list('?category=A')).map((row) => row.name)).toEqual(['Chivas', 'Jameson', 'Jim Beam']);
    expect((await list('?status=low')).map((row) => row.name)).toEqual(['Chivas', 'Jim Beam', 'Syrup']);
    expect((await list('?q=JAM')).map((row) => row.name)).toEqual(['Jameson']);
    expect((await list('?q=%20j%20')).map((row) => row.name)).toEqual(['Jameson', 'Jim Beam']);
    expect((await list('?category=A&status=low&q=jim')).map((row) => row.name)).toEqual(['Jim Beam']);
    expect(await list('?q=%25')).toEqual([]);

    for (const query of ['?category=X', '?status=ok']) {
      const invalid = await get(`/api/inventory/items${query}`);
      expect({ query, status: invalid.status, code: invalid.body.code }).toEqual({
        query,
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
  });

  it('AC 13: Staff is refused on all 4 routes; an unknown id is 404', async () => {
    const item = await created(BULLEIT);
    const staffId = await insertStaff(dataSource, 'Staff', 'พนักงาน');
    const staffToken = (await staffSession(app, staffId)).accessToken;
    const asStaff = { Authorization: `Bearer ${staffToken}` };
    const server = app.getHttpServer();
    const refused = [
      await request(server).get('/api/inventory/items').set(asStaff),
      await request(server).post('/api/inventory/items').set(asStaff).send({ ...BULLEIT, name: 'Staff item' }),
      await request(server).patch(`/api/inventory/items/${item.id}`).set(asStaff).send(form(item)),
      await request(server).post(`/api/inventory/items/${item.id}/archive`).set(asStaff),
    ];
    expect(refused.map((response) => [response.status, response.body.code])).toEqual([
      [403, 'FORBIDDEN'],
      [403, 'FORBIDDEN'],
      [403, 'FORBIDDEN'],
      [403, 'FORBIDDEN'],
    ]);

    const missing = [
      await patch(UNKNOWN, form(item)),
      await archive(UNKNOWN),
      await patch('not-a-uuid', form(item)),
      await archive('not-a-uuid'),
    ];
    expect(missing.map((response) => [response.status, response.body.code])).toEqual([
      [404, 'NOT_FOUND'],
      [404, 'NOT_FOUND'],
      [404, 'NOT_FOUND'],
      [404, 'NOT_FOUND'],
    ]);
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  function get(path: string) {
    return request(app.getHttpServer()).get(path).set(auth());
  }

  function post(body: Body, key?: string) {
    const call = request(app.getHttpServer()).post('/api/inventory/items').set(auth());
    return (key ? call.set('Idempotency-Key', key) : call).send(body);
  }

  function patch(id: string, body: Body) {
    return request(app.getHttpServer()).patch(`/api/inventory/items/${id}`).set(auth()).send(body);
  }

  function archive(id: string) {
    return request(app.getHttpServer()).post(`/api/inventory/items/${id}/archive`).set(auth());
  }

  async function created(body: Body): Promise<ItemResponse> {
    const response = await post(body);
    expect(response.status).toBe(201);
    return response.body.data as ItemResponse;
  }

  async function list(query: string): Promise<ItemResponse[]> {
    const response = await get(`/api/inventory/items${query}`).expect(200);
    return response.body.data as ItemResponse[];
  }

  async function transactions(itemId: string): Promise<unknown[]> {
    return await dataSource.query(
      `SELECT tx_type, delta_quantity, unit_cost_snapshot, created_by FROM inventory_transaction WHERE inventory_item_id = $1`,
      [itemId],
    );
  }

  async function itemCount(name: string): Promise<number> {
    const rows: Array<{ n: string }> = await dataSource.query(
      `SELECT COUNT(*) AS n FROM inventory_item WHERE name = $1`,
      [name],
    );
    return Number(rows[0]?.n);
  }

  async function totalItems(): Promise<number> {
    const rows: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM inventory_item`);
    return Number(rows[0]?.n);
  }

  async function clearStock(): Promise<void> {
    await dataSource.query('DELETE FROM inventory_transaction');
    await dataSource.query('DELETE FROM menu_variant_ingredient');
    await dataSource.query('DELETE FROM inventory_item');
  }
});

function withoutOpening(body: Body): Body {
  return { ...body, openingQty: undefined, openingUnitCost: undefined };
}

function untracked(): Body {
  return {
    ...withoutOpening(BULLEIT),
    name: 'Napkins',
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

/** The whole edit form of an item, as the PATCH body (P-5 Update). */
function form(item: ItemResponse): Body {
  return {
    name: item.name,
    category: item.category,
    unit: item.unit,
    containerName: item.containerName,
    containerSize: item.containerSize,
    lowStockThreshold: item.lowStockThreshold,
    auto86Enabled: item.auto86Enabled,
    purchaseUnit: item.purchaseUnit,
    unitsPerPurchase: item.unitsPerPurchase,
  };
}
