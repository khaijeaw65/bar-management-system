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
import { variantByName } from './customer-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';

type Body = Record<string, unknown>;

const JAMESON: Body = {
  name: 'Jameson',
  category: 'A',
  unit: 'ml',
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: '1400',
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
  openingQty: '2100',
  openingUnitCost: '1.1143',
};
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
const SYRUP: Body = {
  name: 'Syrup',
  category: 'B',
  unit: 'ml',
  containerName: null,
  containerSize: null,
  lowStockThreshold: null,
  auto86Enabled: false,
  purchaseUnit: null,
  unitsPerPurchase: null,
  openingQty: '500',
  openingUnitCost: '0.2000',
};

interface RecipeRow {
  inventory_item_id: string;
  quantity_used: string;
}

describe('Recipe replace API (e2e, BRIEF-087 AC 1-3)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerToken: string;
  let staffToken: string;
  let jamesonId: string;
  let limeId: string;
  let syrupId: string;
  let variantV: string;
  let variantN: string;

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
    await insertStaff(dataSource, 'Owner');
    managerToken = (await staffSession(app, await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ'))).accessToken;
    staffToken = (await staffSession(app, await insertStaff(dataSource, 'Staff S', 'พนักงาน'))).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    jamesonId = await createItem(JAMESON);
    limeId = await createItem(LIME);
    syrupId = await createItem(SYRUP);
    variantV = (await variantByName(dataSource, 'ช้างดราฟต์')).variantId;
    variantN = (await variantByName(dataSource, 'ถั่วทอดสมุนไพร')).variantId;
  });

  it('AC 1: replaces the recipe, repeats safely, and an empty list clears it', async () => {
    const lines = [
      { inventoryItemId: jamesonId, quantity: '45' },
      { inventoryItemId: limeId, quantity: '1' },
    ];
    const expected = {
      variantId: variantV,
      lines: [
        { inventoryItemId: jamesonId, quantity: '45.000' },
        { inventoryItemId: limeId, quantity: '1.000' },
      ].sort((a, b) => (a.inventoryItemId < b.inventoryItemId ? -1 : 1)),
    };
    const expectedRows = expected.lines.map((line) => ({ inventory_item_id: line.inventoryItemId, quantity_used: line.quantity }));

    const first = await put(variantV, { lines });
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual(expected);
    expect(await recipeRows(variantV)).toEqual(expectedRows);

    const again = await put(variantV, { lines });
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual(expected);
    expect(await recipeRows(variantV)).toEqual(expectedRows);

    const cleared = await put(variantV, { lines: [] });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data).toEqual({ variantId: variantV, lines: [] });
    expect(await recipeRows(variantV)).toEqual([]);
  });

  it('AC 2: refuses a bad body, an unknown item or variant, and a newly added archived item; an archived line already there stays', async () => {
    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used) VALUES ($1, $2, 10)`,
      [variantV, syrupId],
    );
    await request(app.getHttpServer()).post(`/api/inventory/items/${syrupId}/archive`).set(bearer(managerToken)).expect(200);
    const before = await ingredientCount();

    const manyLines = Array.from({ length: 51 }, () => ({ inventoryItemId: jamesonId, quantity: '1' }));
    const invalid: Body[] = [
      { lines: [{ inventoryItemId: jamesonId, quantity: '0' }] },
      { lines: [{ inventoryItemId: jamesonId, quantity: '-1' }] },
      { lines: [{ inventoryItemId: jamesonId, quantity: 'abc' }] },
      {
        lines: [
          { inventoryItemId: jamesonId, quantity: '45' },
          { inventoryItemId: jamesonId, quantity: '30' },
        ],
      },
      { lines: manyLines },
    ];
    for (const body of invalid) {
      const response = await put(variantV, body);
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(await ingredientCount()).toBe(before);
    }

    const unknownItem = await put(variantV, { lines: [{ inventoryItemId: UNKNOWN, quantity: '45' }] });
    expect(unknownItem.status).toBe(404);
    expect(unknownItem.body.code).toBe('NOT_FOUND');
    expect(await ingredientCount()).toBe(before);

    const unknownVariant = await put(UNKNOWN, { lines: [{ inventoryItemId: jamesonId, quantity: '45' }] });
    expect(unknownVariant.status).toBe(404);
    expect(unknownVariant.body.code).toBe('NOT_FOUND');
    expect(await ingredientCount()).toBe(before);

    const addArchived = await put(variantN, { lines: [{ inventoryItemId: syrupId, quantity: '10' }] });
    expect(addArchived.status).toBe(409);
    expect(addArchived.body.code).toBe('INVENTORY_ITEM_ARCHIVED');
    expect(await ingredientCount()).toBe(before);

    const keepArchived = await put(variantV, {
      lines: [
        { inventoryItemId: syrupId, quantity: '10' },
        { inventoryItemId: jamesonId, quantity: '45' },
      ],
    });
    expect(keepArchived.status).toBe(200);
    expect((await recipeRows(variantV)).map((row) => row.inventory_item_id).sort()).toEqual([jamesonId, syrupId].sort());
  });

  it('AC 3: Staff without menu:write is refused', async () => {
    const response = await request(app.getHttpServer())
      .put(`/api/menu/variants/${variantV}/ingredients`)
      .set(bearer(staffToken))
      .send({ lines: [{ inventoryItemId: jamesonId, quantity: '45' }] });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
    expect(await ingredientCount()).toBe(0);
  });

  function bearer(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  function put(variantId: string, body: Body) {
    return request(app.getHttpServer())
      .put(`/api/menu/variants/${variantId}/ingredients`)
      .set(bearer(managerToken))
      .send(body);
  }

  async function createItem(body: Body): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/inventory/items').set(bearer(managerToken)).send(body);
    expect(response.status).toBe(201);
    return response.body.data.id as string;
  }

  async function recipeRows(variantId: string): Promise<RecipeRow[]> {
    return await dataSource.query(
      `SELECT inventory_item_id, quantity_used FROM menu_variant_ingredient
       WHERE menu_item_variant_id = $1 ORDER BY inventory_item_id`,
      [variantId],
    );
  }

  async function ingredientCount(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT COUNT(*)::text AS count FROM menu_variant_ingredient`);
    return Number(rows[0]?.count);
  }
});
