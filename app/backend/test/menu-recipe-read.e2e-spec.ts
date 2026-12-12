import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { MenuItem } from '@bar/contracts';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

interface RecipeLineResponse {
  inventoryItemId: string;
  name: string;
  category: string;
  unit: string;
  containerName: string | null;
  containerSize: string | null;
  quantity: string;
  isActive: boolean;
}

interface MenuItemRecipesResponse {
  menuItemId: string;
  variants: Array<{ variantId: string; lines: RecipeLineResponse[] }>;
}

function bottle(name: string): Record<string, unknown> {
  return {
    name,
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700',
    lowStockThreshold: null,
    auto86Enabled: false,
    purchaseUnit: null,
    unitsPerPurchase: null,
  };
}

describe('Menu item recipes read (e2e, BRIEF-099 AC 1-2)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerToken: string;
  let staffToken: string;
  let menuItemId: string;
  let ginId: string;
  let campariId: string;
  let regularId: string;
  let doubleId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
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
    const managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);

    ginId = await createItem(bottle('Gin'));
    campariId = await createItem(bottle('Campari'));
    const negroni = await menuItemByName('เนโกรนี');
    menuItemId = negroni.id;
    const plain = negroni.variants.find((variant) => variant.name === 'ปกติ');
    if (!plain) throw new Error('เนโกรนี ปกติ missing from the seed');
    regularId = plain.id;

    // PATCH ①: add ดับเบิล and ทดลอง next to the seeded ปกติ.
    const first = await patchItem(
      edit(negroni, [
        { id: regularId, name: 'ปกติ', price: plain.price },
        { name: 'ดับเบิล', price: '320.00' },
        { name: 'ทดลอง', price: '200.00' },
      ]),
    );
    doubleId = variantId(first, 'ดับเบิล');
    const trialId = variantId(first, 'ทดลอง');
    await putRecipe(regularId, [
      { inventoryItemId: ginId, quantity: '30' },
      { inventoryItemId: campariId, quantity: '30' },
    ]);
    await putRecipe(trialId, [{ inventoryItemId: ginId, quantity: '30' }]);

    // PATCH ②: ทดลอง is left out → switched off, its recipe line stays in the table.
    await patchItem(
      edit(first, [
        { id: regularId, name: 'ปกติ', price: plain.price },
        { id: doubleId, name: 'ดับเบิล', price: '320.00' },
      ]),
    );
  });

  it('AC-1: lists every active variant with its lines by item name, the switched-off one absent, no cost', async () => {
    const res = await read(menuItemId, managerToken).expect(200);
    const body = res.body.data as MenuItemRecipesResponse;

    expect(body.menuItemId).toBe(menuItemId);
    expect(body.variants.map((variant) => variant.variantId).sort()).toEqual([regularId, doubleId].sort());
    const regular = body.variants.find((variant) => variant.variantId === regularId);
    expect(regular?.lines).toEqual([
      {
        inventoryItemId: campariId,
        name: 'Campari',
        category: 'A',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700.000',
        quantity: '30.000',
        isActive: true,
      },
      {
        inventoryItemId: ginId,
        name: 'Gin',
        category: 'A',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700.000',
        quantity: '30.000',
        isActive: true,
      },
    ]);
    expect(body.variants.find((variant) => variant.variantId === doubleId)?.lines).toEqual([]);
    expect(JSON.stringify(res.body)).not.toContain('averageCost');
  });

  it('AC-2: an archived item keeps its line as inactive; unknown item 404; Staff 403', async () => {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${ginId}/archive`)
      .set(bearer(managerToken))
      .expect(200);

    const res = await read(menuItemId, managerToken).expect(200);
    const regular = (res.body.data as MenuItemRecipesResponse).variants.find((variant) => variant.variantId === regularId);
    expect(regular?.lines.find((line) => line.inventoryItemId === ginId)).toMatchObject({ name: 'Gin', isActive: false });

    const missing = await read(randomUUID(), managerToken).expect(404);
    expect(missing.body.code).toBe('NOT_FOUND');
    const denied = await read(menuItemId, staffToken).expect(403);
    expect(denied.body.code).toBe('FORBIDDEN');
  });

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function read(id: string, token: string): request.Test {
    return request(app.getHttpServer()).get(`/api/menu/items/${id}/ingredients`).set(bearer(token));
  }

  async function createItem(body: Record<string, unknown>): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/inventory/items')
      .set(bearer(managerToken))
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(201);
    return res.body.data.id as string;
  }

  async function putRecipe(variant: string, lines: Array<{ inventoryItemId: string; quantity: string }>): Promise<void> {
    await request(app.getHttpServer())
      .put(`/api/menu/variants/${variant}/ingredients`)
      .set(bearer(managerToken))
      .send({ lines })
      .expect(200);
  }

  async function menuItemByName(name: string): Promise<MenuItem> {
    const rows: Array<{ id: string }> = await dataSource.query(`SELECT id FROM menu_item WHERE name = $1`, [name]);
    const id = rows[0]?.id;
    if (!id) throw new Error(`${name} missing from the seed`);
    const res = await request(app.getHttpServer()).get(`/api/menu/items/${id}`).set(bearer(managerToken)).expect(200);
    return res.body.data as MenuItem;
  }

  async function patchItem(body: Record<string, unknown>): Promise<MenuItem> {
    const res = await request(app.getHttpServer())
      .patch(`/api/menu/items/${menuItemId}`)
      .set(bearer(managerToken))
      .send(body)
      .expect(200);
    return res.body.data as MenuItem;
  }
});

function edit(item: MenuItem, variants: Array<{ id?: string; name: string; price: string }>): Record<string, unknown> {
  return {
    categoryId: item.categoryId,
    name: item.name,
    description: item.description,
    itemType: item.itemType,
    station: item.station,
    isPromo: item.isPromo,
    variants,
    updatedAt: item.updatedAt,
  };
}

function variantId(item: MenuItem, name: string): string {
  const found = item.variants.find((variant) => variant.name === name && variant.isAvailable);
  if (!found) throw new Error(`variant ${name} missing from the PATCH response`);
  return found.id;
}
