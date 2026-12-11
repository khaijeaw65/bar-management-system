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
type Variant = { itemId: string; variantId: string };

const COUNTS = '/api/inventory/counts';

/** §6: A, ml, ขวด 700, opening 2100 @ 1.0000 (as stock-loss-adjust.e2e-spec.ts). */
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

/** K1 as stock-count.e2e-spec.ts: no container, no opening stock, so the claim is allowed at 0. */
const K1: Body = {
  name: 'K1',
  category: 'A',
  unit: 'ml',
  containerName: null,
  containerSize: null,
  lowStockThreshold: null,
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
};

describe('Stock loss row flags (e2e, BRIEF-106 AC 1)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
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
    const managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    beer = await variantByName(dataSource, 'ช้างดราฟต์');
    singha = await variantByName(dataSource, 'สิงห์ดราฟต์');
    leo = await variantByName(dataSource, 'ลีโอขวด');
  });

  it('AC 1: each row carries overThreshold / soldBeyond = any of its measured opens; other fields unchanged', async () => {
    // Jameson: 17 × 30 ml = 510 used of 700 → missing 190 (27 %) > 10 %.
    const jameson = await createItem(item('Jameson'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '30' }]);
    await open(jameson);
    await pour('T1', beer.variantId, 17);
    await open(jameson);

    // Jim: 21 × 50 ml = 1050 used after one open of 700 → sold beyond.
    const jim = await createItem(item('Jim'));
    await putRecipe(singha.variantId, [{ inventoryItemId: jim, quantity: '50' }]);
    await open(jim);
    await pour('T2', singha.variantId, 21);
    await open(jim);

    // K1: claim 300 at 0, stock −90, count 150 → unmet = 300 − 90 − 150 = 60, no opens.
    const k1 = await createItem(K1);
    await putRecipe(leo.variantId, [{ inventoryItemId: k1, quantity: '10' }]);
    await override(leo.itemId, '300');
    await adjust(k1, 'out', '90');
    await countAndConfirm(k1, '150');

    const list = await request(app.getHttpServer()).get('/api/inventory/loss').set(bearer(managerToken)).expect(200);
    const rows = list.body.data.items as Array<Record<string, unknown>>;
    const byId = (id: string) => rows.find((row) => row.inventoryItemId === id);

    expect(byId(jameson)).toEqual({
      inventoryItemId: jameson,
      name: 'Jameson',
      unit: 'ml',
      opens: 1,
      used: '510.000',
      missing: '190.000',
      explained: '0.000',
      unmetQty: '0.000',
      unaccounted: '190.000',
      unaccountedValue: '190.00',
      flagged: true,
      overThreshold: true,
      soldBeyond: false,
    });
    expect(byId(jim)).toEqual({
      inventoryItemId: jim,
      name: 'Jim',
      unit: 'ml',
      opens: 1,
      used: '1050.000',
      missing: '0.000',
      explained: '0.000',
      unmetQty: '0.000',
      unaccounted: '0.000',
      unaccountedValue: '0.00',
      flagged: true,
      overThreshold: false,
      soldBeyond: true,
    });
    expect(byId(k1)).toMatchObject({
      name: 'K1',
      opens: 0,
      missing: '0.000',
      unmetQty: '60.000',
      flagged: true,
      overThreshold: false,
      soldBeyond: false,
    });
  });

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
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

  async function open(itemId: string): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/open`)
      .set(bearer(staffToken))
      .send({ clientKey: randomUUID() })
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

  async function override(menuItemId: string, claimedQty: string): Promise<void> {
    await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId, claimedQty })
      .expect(200);
  }

  async function adjust(itemId: string, direction: 'in' | 'out', qty: string): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/adjustments`)
      .set(bearer(managerToken))
      .send({ direction, qty, reason: 'other', note: 'BRIEF-106 fixture', clientKey: randomUUID() })
      .expect(201);
  }

  async function countAndConfirm(itemId: string, countedQty: string): Promise<void> {
    await request(app.getHttpServer())
      .put(`${COUNTS}/current`)
      .set(bearer(managerToken))
      .send({ lines: [{ inventoryItemId: itemId, countedQty }] })
      .expect(200);
    const submitted = await request(app.getHttpServer())
      .post(`${COUNTS}/current/submit`)
      .set(bearer(managerToken))
      .expect(200);
    await request(app.getHttpServer())
      .post(`${COUNTS}/${submitted.body.data.id as string}/confirm`)
      .set(bearer(managerToken))
      .expect(200);
  }
});
