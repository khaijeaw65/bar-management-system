import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Order } from '@bar/contracts';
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

interface ListItem {
  id: string;
  name: string;
  averageCost?: string | null;
  sinceOpen?: { used: string; size: string } | null;
}

const JAMESON: Body = {
  name: 'Jameson',
  category: 'A',
  unit: 'ml',
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: '100',
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
  openingQty: '1400',
  openingUnitCost: '1.0000',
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
  category: 'A',
  unit: 'ml',
  containerName: null,
  containerSize: null,
  lowStockThreshold: null,
  auto86Enabled: false,
  purchaseUnit: null,
  unitsPerPurchase: null,
  openingQty: '500',
  openingUnitCost: '0.5000',
};

describe('Stock list for bar staff (e2e, BRIEF-102 AC 1-4)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerToken: string;
  let staffToken: string;
  let nobodyToken: string;
  let negroni: { itemId: string; variantId: string };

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
    // An Owner first, so PermissionsGuard enforces permissions.
    await insertStaff(dataSource, 'Owner O', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    const nobodyId = await insertStaff(dataSource, 'Nobody', null);
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    nobodyToken = (await staffSession(app, nobodyId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    negroni = await variantByName(dataSource, 'เนโกรนี');
  });

  it('AC 1: Staff reads the list without any averageCost key; Manager still gets the cost', async () => {
    await createItem(JAMESON);

    const asStaff = await list(staffToken).expect(200);
    const asManager = await list(managerToken).expect(200);

    const staffItems = asStaff.body.data as ListItem[];
    expect(staffItems.map((item) => item.name)).toEqual(['Jameson']);
    expect(staffItems.map((item) => 'averageCost' in item)).toEqual([false]);
    const managerItems = asManager.body.data as ListItem[];
    expect(managerItems.map((item) => [item.name, item.averageCost])).toEqual([['Jameson', '1.0000']]);
  });

  it('AC 2: a staff member in no group is refused with both list codes as missing', async () => {
    const response = await list(nobodyToken).expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
    expect(response.body.data).toEqual({ missing: ['inventory:manage', 'inventory:open_container', 'shift:manage'] });
  });

  it('AC 3: Staff is still refused on the writes and the loss read; Manager writes still carry the cost', async () => {
    const jameson = await createItem(JAMESON);
    const server = app.getHttpServer();
    const asStaff = bearer(staffToken);

    const refused = [
      await request(server).post('/api/inventory/items').set(asStaff).send({ ...JAMESON, name: 'Staff item' }),
      await request(server).patch(`/api/inventory/items/${jameson}`).set(asStaff).send(form(JAMESON)),
      await request(server).post(`/api/inventory/items/${jameson}/archive`).set(asStaff),
      await request(server).get('/api/inventory/loss').set(asStaff),
    ];
    expect(refused.map((response) => [response.status, response.body.code])).toEqual([
      [403, 'FORBIDDEN'],
      [403, 'FORBIDDEN'],
      [403, 'FORBIDDEN'],
      [403, 'FORBIDDEN'],
    ]);

    const created = await request(server)
      .post('/api/inventory/items')
      .set(bearer(managerToken))
      .set('Idempotency-Key', randomUUID())
      .send({ ...JAMESON, name: 'Bulleit' })
      .expect(201);
    const patched = await request(server)
      .patch(`/api/inventory/items/${jameson}`)
      .set(bearer(managerToken))
      .send(form(JAMESON))
      .expect(200);
    expect(created.body.data.averageCost).toBe('1.0000');
    expect(patched.body.data.averageCost).toBe('1.0000');
  });

  it('AC 4: sinceOpen follows the open container through orders, a void, a new open and its undo', async () => {
    const jameson = await createItem(JAMESON);
    await createItem(LIME);
    await createItem(SYRUP);
    await putRecipe(negroni.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);

    expect(await sinceOpenOf('Jameson')).toBeNull();

    await open(jameson);
    const visitId = await openSeatVisit('T2');
    const first = await placeOrder(visitId, negroni.variantId);
    await placeOrder(visitId, negroni.variantId);
    expect(await sinceOpenOf('Jameson')).toEqual({ used: '100.000', size: '700.000' });

    await voidLine(lineOf(first));
    expect(await sinceOpenOf('Jameson')).toEqual({ used: '50.000', size: '700.000' });

    const second = await open(jameson);
    expect(await sinceOpenOf('Jameson')).toEqual({ used: '0.000', size: '700.000' });

    await request(app.getHttpServer()).delete(`/api/inventory/opens/${second}`).set(bearer(staffToken)).expect(200);
    expect(await sinceOpenOf('Jameson')).toEqual({ used: '50.000', size: '700.000' });

    expect(await sinceOpenOf('Lime')).toBeNull();
    expect(await sinceOpenOf('Syrup')).toBeNull();
  });

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function list(token: string): request.Test {
    return request(app.getHttpServer()).get('/api/inventory/items').set(bearer(token));
  }

  function form(body: Body): Body {
    const { openingQty: _quantity, openingUnitCost: _cost, ...fields } = body;
    return fields;
  }

  // Read as the Manager: sinceOpen is on every caller's list, and AC 1 already covers the staff read.
  async function sinceOpenOf(name: string): Promise<ListItem['sinceOpen'] | 'absent'> {
    const response = await list(managerToken).expect(200);
    const found = (response.body.data as ListItem[]).find((item) => item.name === name);
    if (!found) throw new Error(`${name} not in the list`);
    return 'sinceOpen' in found ? found.sinceOpen : 'absent';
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

  async function open(itemId: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/open`)
      .set(bearer(staffToken))
      .send({ clientKey: randomUUID() })
      .expect(200);
    return res.body.data.id as string;
  }

  async function openSeatVisit(label: string): Promise<string> {
    const seat = await seatByLabel(dataSource, label);
    const res = await openVisit(app, staffToken, seat.id).expect(201);
    return res.body.data.visit.id as string;
  }

  async function placeOrder(visitId: string, variantId: string): Promise<Order> {
    const res = await request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken))
      .send({ items: [{ variantId, quantity: 1 }] })
      .expect(201);
    return res.body.data as Order;
  }

  function lineOf(order: Order): string {
    const id = order.tickets[0]?.items[0]?.id;
    if (!id) throw new Error('order line missing');
    return id;
  }

  async function voidLine(lineId: string): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/order-items/${lineId}/void`)
      .set(bearer(managerToken))
      .send({ reason: 'spoiled' })
      .expect(200);
  }
});
