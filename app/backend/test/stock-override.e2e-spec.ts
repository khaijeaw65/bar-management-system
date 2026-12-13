import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Order } from '@bar/contracts';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { seedVenue } from '../src/cli/seed-venue.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { openVisit, seatByLabel, variantByName, waitFor } from './customer-fixtures.js';
import { clearStaffAndVenue, httpPort, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN_MENU_ITEM_ID = '99999999-9999-4999-8999-999999999999';
const RETRY_IDEMPOTENCY_KEY = '7c3a1f20-4e5b-4a89-9d01-3b2c4d5e6f70';

type Body = Record<string, unknown>;

interface AvailabilityEvent {
  menuItemId: string;
  name: string;
  isAvailable: boolean;
  reason?: string | null;
  autoVoided: unknown[];
  notVoided: unknown[];
}

interface OverrideRow {
  id: string;
  inventory_item_id: string;
  menu_item_id: string;
  staff_id: string;
  system_qty: string;
  claimed_qty: string | null;
  status: string;
  cleared_at: Date | null;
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
  openingQty: '45',
  openingUnitCost: '1.0000',
};

describe('Stock overrides (e2e, BRIEF-090 AC 12-17)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let staffId: string;
  let managerToken: string;
  let staffToken: string;
  let jamesonId: string;
  let beerItemId: string;
  let variantV: string;
  let wItemId: string;
  let wVariant1: string;
  const sockets: Socket[] = [];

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

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    // Insert an Owner first so PermissionsGuard enforces permissions.
    await insertStaff(dataSource, 'Owner O', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);

    jamesonId = await createItem(JAMESON);
    const beer = await variantByName(dataSource, 'ช้างดราฟต์');
    beerItemId = beer.itemId;
    variantV = beer.variantId;
    const w = await variantByName(dataSource, 'โอลด์แฟชั่น');
    wItemId = w.itemId;
    wVariant1 = w.variantId;

    await putRecipe(variantV, [{ inventoryItemId: jamesonId, quantity: '45' }]);
    await putRecipe(wVariant1, [{ inventoryItemId: jamesonId, quantity: '45' }]);
  });

  it('AC-12: override unlocks ordering, allows re-sending the 409 order with the same Idempotency-Key, and emits available', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    await placeOrder(visitId, variantV, 1, RETRY_IDEMPOTENCY_KEY).expect(409);

    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    const overrideRes = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId })
      .expect(200);
    expect(overrideRes.body.data).toMatchObject({
      menuItemId: beerItemId,
      overrides: [
        {
          id: expect.any(String),
          inventoryItemId: jamesonId,
          systemQty: '0.000',
          claimedQty: null,
          createdAt: expect.any(String),
        },
      ],
    });

    const rows = await overrideRows(beerItemId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      inventory_item_id: jamesonId,
      menu_item_id: beerItemId,
      staff_id: staffId,
      system_qty: '0.000',
      claimed_qty: null,
      status: 'open',
      cleared_at: null,
    });

    await waitFor(() => availability.some((event) => event.menuItemId === beerItemId), 'AC-12 override event');
    expect(availability).toEqual(
      expect.arrayContaining([
        {
          menuItemId: beerItemId,
          name: 'ช้างดราฟต์',
          isAvailable: true,
          reason: null,
          autoVoided: [],
          notVoided: [],
        },
      ]),
    );

    await placeOrder(visitId, variantV, 1, RETRY_IDEMPOTENCY_KEY).expect(201);
    expect(await onHand(jamesonId)).toBe('-45.000');
  });

  it('AC-13: claimedQty is rejected with 400 when two ingredients block and stored as 700.000 when one blocks', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const syrupId = await createItem({
      name: 'Syrup',
      category: 'B',
      unit: 'ml',
      containerName: null,
      containerSize: null,
      lowStockThreshold: null,
      auto86Enabled: true,
      purchaseUnit: null,
      unitsPerPurchase: null,
    });
    await putRecipe(variantV, [
      { inventoryItemId: jamesonId, quantity: '45' },
      { inventoryItemId: syrupId, quantity: '10' },
    ]);

    const rejected = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId, claimedQty: '700' })
      .expect(400);
    expect(rejected.body.code).toBe('VALIDATION_ERROR');
    expect(await overrideRows(beerItemId)).toHaveLength(0);

    await putRecipe(variantV, [{ inventoryItemId: jamesonId, quantity: '45' }]);
    const accepted = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId, claimedQty: '700' })
      .expect(200);
    expect(accepted.body.data.overrides).toHaveLength(1);
    expect(accepted.body.data.overrides[0]?.claimedQty).toBe('700.000');

    const rows = await overrideRows(beerItemId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.claimed_qty).toBe('700.000');
  });

  it('AC-14a: repeating the same override in sequence returns the same row and emits no second event', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    const first = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId })
      .expect(200);
    await waitFor(() => availability.length >= 1, 'AC-14a first event');
    await new Promise((resolve) => setTimeout(resolve, 250));
    const afterFirst = availability.length;

    const second = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId })
      .expect(200);
    expect(second.body.data.overrides).toEqual(first.body.data.overrides);
    expect(await overrideRows(beerItemId)).toHaveLength(1);

    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(availability).toHaveLength(afterFirst);
  });

  it('AC-14b: concurrent overrides on the same item create one row and both return 200 with the same rows', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/inventory/overrides')
        .set(bearer(staffToken))
        .send({ menuItemId: beerItemId }),
      request(app.getHttpServer())
        .post('/api/inventory/overrides')
        .set(bearer(staffToken))
        .send({ menuItemId: beerItemId }),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.body.data.overrides).toHaveLength(1);
    expect(res2.body.data.overrides).toEqual(res1.body.data.overrides);
    expect(await overrideRows(beerItemId)).toHaveLength(1);
  });

  it('AC-14c: concurrent override and mark-unavailable on the same item with a pending line both complete without 500', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const [overrideRes, soldOutRes] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/inventory/overrides')
        .set(bearer(staffToken))
        .send({ menuItemId: beerItemId }),
      request(app.getHttpServer())
        .post(`/api/menu/items/${beerItemId}/mark-unavailable`)
        .set(bearer(managerToken)),
    ]);

    expect(overrideRes.status).toBe(200);
    expect(soldOutRes.status).toBe(200);
  });

  it('AC-15: overriding item X also unblocks item Y when both use the same ingredient (DR-056)', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId })
      .expect(200);

    const beerDetail = await request(app.getHttpServer())
      .get(`/api/menu/items/${beerItemId}`)
      .set(bearer(staffToken))
      .expect(200);
    expect(beerDetail.body.data).toMatchObject({ availableNow: true, unavailableReason: null });
    expect(beerDetail.body.data.variants[0]?.blockedBy).toBeUndefined();

    const wDetail = await request(app.getHttpServer())
      .get(`/api/menu/items/${wItemId}`)
      .set(bearer(staffToken))
      .expect(200);
    const wFirst = (wDetail.body.data.variants as Array<{ id: string; blockedBy?: Array<{ inventoryItemId: string }> }>).find(
      (variant) => variant.id === wVariant1,
    );
    expect(wFirst?.blockedBy).toBeUndefined();
  });

  it('AC-16: override stays open while stock <= 0, clears when stock returns > 0 (status stays open), and blocks again at 0', async () => {
    const visitId = await openSeatVisit('T1');
    const orderA = (await placeOrder(visitId, variantV, 1).expect(201)).body.data as Order;
    const lineA = orderA.tickets[0]?.items[0]?.id;
    if (!lineA) throw new Error('missing line A');

    await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId })
      .expect(200);

    const orderB = (await placeOrder(visitId, variantV, 1).expect(201)).body.data as Order;
    const lineB = orderB.tickets[0]?.items[0]?.id;
    if (!lineB) throw new Error('missing line B');
    expect(await onHand(jamesonId)).toBe('-45.000');

    // Void B: stock returns from -45 to 0 (still <= 0) -> cleared_at stays null
    await request(app.getHttpServer())
      .post(`/api/order-items/${lineB}/void`)
      .set(bearer(managerToken))
      .send({ reason: 'wrong_order' })
      .expect(200);
    expect(await onHand(jamesonId)).toBe('0.000');
    const afterVoidB = await overrideRows(beerItemId);
    expect(afterVoidB[0]?.cleared_at).toBeNull();
    expect(afterVoidB[0]?.status).toBe('open');

    // Void A: stock returns from 0 to 45 (> 0) -> cleared_at set, status stays 'open'
    await request(app.getHttpServer())
      .post(`/api/order-items/${lineA}/void`)
      .set(bearer(managerToken))
      .send({ reason: 'wrong_order' })
      .expect(200);
    expect(await onHand(jamesonId)).toBe('45.000');
    const afterVoidA = await overrideRows(beerItemId);
    expect(afterVoidA[0]?.cleared_at).not.toBeNull();
    expect(afterVoidA[0]?.status).toBe('open');

    // Order C takes stock from 45 to 0 -> 201; Order D is blocked again -> 409 out_of_stock
    await placeOrder(visitId, variantV, 1).expect(201);
    const orderD = await placeOrder(visitId, variantV, 1).expect(409);
    expect(orderD.body).toMatchObject({
      code: 'ITEM_UNAVAILABLE',
      data: { details: [{ variantId: variantV, reason: 'out_of_stock' }] },
    });
  });

  it('AC-17: nothing blocked returns 200 [], unknown menuItemId returns 404 ไม่พบเมนู, and missing permission returns 403', async () => {
    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    const nothingBlocked = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: beerItemId })
      .expect(200);
    expect(nothingBlocked.body.data).toEqual({ menuItemId: beerItemId, overrides: [] });
    expect(await overrideRows(beerItemId)).toHaveLength(0);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(availability).toHaveLength(0);

    const notFound = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: UNKNOWN_MENU_ITEM_ID })
      .expect(404);
    expect(notFound.body).toMatchObject({ code: 'NOT_FOUND', message: 'ไม่พบเมนู' });

    const noGroupId = await insertStaff(dataSource, 'NoGroup', null);
    const noGroupToken = (await staffSession(app, noGroupId)).accessToken;
    const forbidden = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(noGroupToken))
      .send({ menuItemId: beerItemId })
      .expect(403);
    expect(forbidden.body.code).toBe('FORBIDDEN');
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

  async function openSeatVisit(label: string): Promise<string> {
    const seat = await seatByLabel(dataSource, label);
    const res = await openVisit(app, staffToken, seat.id).expect(201);
    return res.body.data.visit.id as string;
  }

  function placeOrder(visitId: string, variantId: string, quantity: number, key?: string): request.Test {
    const req = request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken));
    if (key) req.set('Idempotency-Key', key);
    return req.send({ items: [{ variantId, quantity }] });
  }

  async function onHand(itemId: string): Promise<string> {
    const rows: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand::text FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    return rows[0]?.quantity_on_hand ?? '';
  }

  async function overrideRows(menuItemId: string): Promise<OverrideRow[]> {
    return await dataSource.query(
      `SELECT id, inventory_item_id, menu_item_id, staff_id,
              system_qty::text, claimed_qty::text, status, cleared_at
       FROM stock_override
       WHERE menu_item_id = $1
       ORDER BY inventory_item_id ASC`,
      [menuItemId],
    );
  }

  function connectStaffSocket(): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = io(`http://127.0.0.1:${httpPort(app)}/staff`, {
        transports: ['websocket'],
        reconnection: false,
        timeout: 4_000,
        auth: { token: staffToken },
        extraHeaders: { origin: 'http://localhost:3000' },
      });
      socket.once('connect', () => {
        sockets.push(socket);
        resolve(socket);
      });
      socket.once('connect_error', (error) => {
        socket.close();
        reject(error);
      });
    });
  }
});
