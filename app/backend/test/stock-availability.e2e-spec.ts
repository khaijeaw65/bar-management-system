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
import { Clock } from '../src/common/clock.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { asGuest, openVisit, seatByLabel, startGuest, variantByName, waitFor } from './customer-fixtures.js';
import { clearStaffAndVenue, httpPort, insertStaff, staffSession } from './staff-session.js';

const FRIDAY_2300 = new Date('2026-10-16T16:00:00.000Z');

type Body = Record<string, unknown>;

interface AvailabilityEvent {
  menuItemId: string;
  name: string;
  isAvailable: boolean;
  reason?: string | null;
  autoVoided: unknown[];
  notVoided: unknown[];
}

interface StockLowEvent {
  inventoryItemId: string;
  name: string;
  quantityOnHand: string;
  lowStockThreshold: string | null;
  status: 'low' | 'out';
}

interface MenuVariantResponse {
  id: string;
  name: string;
  isAvailable: boolean;
  blockedBy?: Array<{
    inventoryItemId: string;
    name: string;
    containerName: string | null;
    containerSize: string | null;
    unit: string;
  }>;
}

interface MenuItemResponse {
  id: string;
  name: string;
  availableNow: boolean;
  unavailableReason: string | null;
  variants: MenuVariantResponse[];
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

describe('Stock derived availability and events (e2e, BRIEF-090 AC 1-11, 18, 19)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerToken: string;
  let staffToken: string;
  let jamesonId: string;
  let beerItemId: string;
  let variantV: string;
  let wItemId: string;
  let wVariant1: string;
  let wVariant2: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue({ now: () => FRIDAY_2300 })
      .compile();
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
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);

    jamesonId = await createItem(JAMESON);
    const beer = await variantByName(dataSource, 'ช้างดราฟต์');
    beerItemId = beer.itemId;
    variantV = beer.variantId;

    const wRows: Array<{ itemId: string; variantId: string; variantName: string }> = await dataSource.query(
      `SELECT i.id AS "itemId", v.id AS "variantId", v.name AS "variantName"
       FROM menu_item i JOIN menu_item_variant v ON v.menu_item_id = i.id
       WHERE i.name = 'โอลด์แฟชั่น'
       ORDER BY v.price ASC`,
    );
    const first = wRows.find((r) => r.variantName === 'ปกติ');
    const second = wRows.find((r) => r.variantName === 'ดับเบิล');
    if (!first || !second) throw new Error('โอลด์แฟชั่น variants missing');
    wItemId = first.itemId;
    wVariant1 = first.variantId;
    wVariant2 = second.variantId;

    await putRecipe(variantV, [{ inventoryItemId: jamesonId, quantity: '45' }]);
    await putRecipe(wVariant1, [{ inventoryItemId: jamesonId, quantity: '45' }]);
  });

  it('AC-1: staff menu list and detail mark a blocked single-variant item out_of_stock with blockedBy', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const expectedBlocked = [
      {
        inventoryItemId: jamesonId,
        name: 'Jameson',
        containerName: 'ขวด',
        containerSize: '700.000',
        unit: 'ml',
      },
    ];

    const listRes = await request(app.getHttpServer())
      .get('/api/menu/items')
      .set(bearer(staffToken))
      .expect(200);
    const listed = (listRes.body.data.items as MenuItemResponse[]).find((item) => item.id === beerItemId);
    expect(listed).toMatchObject({ availableNow: false, unavailableReason: 'out_of_stock' });
    expect(listed?.variants[0]?.blockedBy).toEqual(expectedBlocked);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/menu/items/${beerItemId}`)
      .set(bearer(staffToken))
      .expect(200);
    const detail = detailRes.body.data as MenuItemResponse;
    expect(detail).toMatchObject({ availableNow: false, unavailableReason: 'out_of_stock' });
    expect(detail.variants[0]?.blockedBy).toEqual(expectedBlocked);
  });

  it('AC-2: category C, auto86Enabled false, archived ingredient, and no-recipe variants stay available without blockedBy', async () => {
    const limeId = await createItem({
      name: 'Lime',
      category: 'C',
      unit: 'piece',
      containerName: null,
      containerSize: null,
      lowStockThreshold: null,
      auto86Enabled: false,
      purchaseUnit: null,
      unitsPerPurchase: null,
    });
    const ginId = await createItem({
      name: 'Gin',
      category: 'A',
      unit: 'ml',
      containerName: null,
      containerSize: null,
      lowStockThreshold: null,
      auto86Enabled: false,
      purchaseUnit: null,
      unitsPerPurchase: null,
    });
    const rumId = await createItem({
      name: 'Rum',
      category: 'A',
      unit: 'ml',
      containerName: null,
      containerSize: null,
      lowStockThreshold: null,
      auto86Enabled: true,
      purchaseUnit: null,
      unitsPerPurchase: null,
    });

    const singha = await variantByName(dataSource, 'สิงห์ดราฟต์');
    const leo = await variantByName(dataSource, 'ลีโอขวด');
    const negroni = await variantByName(dataSource, 'เนโกรนี');

    await putRecipe(singha.variantId, [{ inventoryItemId: limeId, quantity: '1' }]);
    await putRecipe(leo.variantId, [{ inventoryItemId: ginId, quantity: '45' }]);
    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)
       VALUES ($1, $2, '45.000')`,
      [negroni.variantId, rumId],
    );
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${rumId}/archive`)
      .set(bearer(managerToken))
      .expect(200);

    const listRes = await request(app.getHttpServer())
      .get('/api/menu/items')
      .set(bearer(staffToken))
      .expect(200);
    const items = listRes.body.data.items as MenuItemResponse[];

    for (const name of ['สิงห์ดราฟต์', 'ลีโอขวด', 'เนโกรนี', 'ไฮบอลมะนาวโซดา']) {
      const item = items.find((entry) => entry.name === name);
      expect(item).toMatchObject({ availableNow: true, unavailableReason: null });
      for (const variant of item?.variants ?? []) {
        expect(variant.blockedBy).toBeUndefined();
      }
    }
  });

  it('AC-3: item with two variants stays available when only one variant is blocked', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/menu/items/${wItemId}`)
      .set(bearer(staffToken))
      .expect(200);
    const detail = detailRes.body.data as MenuItemResponse;
    expect(detail).toMatchObject({ availableNow: true, unavailableReason: null });

    const first = detail.variants.find((variant) => variant.id === wVariant1);
    const second = detail.variants.find((variant) => variant.id === wVariant2);
    expect(first?.blockedBy).toEqual([
      {
        inventoryItemId: jamesonId,
        name: 'Jameson',
        containerName: 'ขวด',
        containerSize: '700.000',
        unit: 'ml',
      },
    ]);
    expect(second?.blockedBy).toBeUndefined();
  });

  it('AC-4: manual sold_out and out_of_window win over out_of_stock while keeping variant blockedBy', async () => {
    const visitId = await openSeatVisit('T1');
    const orderRes = await placeOrder(visitId, variantV, 1).expect(201);
    const order = orderRes.body.data as Order;
    const ticketId = order.tickets[0]?.id;
    if (!ticketId) throw new Error('missing ticket');

    // Accept the ticket so mark-unavailable does not auto-void it and return stock.
    await request(app.getHttpServer())
      .post(`/api/tickets/${ticketId}/accept`)
      .set(bearer(managerToken))
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/menu/items/${beerItemId}/mark-unavailable`)
      .set(bearer(managerToken))
      .expect(200);

    expect(await onHand(jamesonId)).toBe('0.000');

    const soldOutDetail = await request(app.getHttpServer())
      .get(`/api/menu/items/${beerItemId}`)
      .set(bearer(staffToken))
      .expect(200);
    const soldOutItem = soldOutDetail.body.data as MenuItemResponse;
    expect(soldOutItem).toMatchObject({ availableNow: false, unavailableReason: 'sold_out' });
    expect(soldOutItem.variants[0]?.blockedBy?.[0]?.inventoryItemId).toBe(jamesonId);

    const promo = await variantByName(dataSource, 'ลีโอ 4 ขวด + ถังน้ำแข็ง');
    await putRecipe(promo.variantId, [{ inventoryItemId: jamesonId, quantity: '45' }]);
    const windowDetail = await request(app.getHttpServer())
      .get(`/api/menu/items/${promo.itemId}`)
      .set(bearer(staffToken))
      .expect(200);
    const windowItem = windowDetail.body.data as MenuItemResponse;
    expect(windowItem).toMatchObject({ availableNow: false, unavailableReason: 'out_of_window' });
    expect(windowItem.variants[0]?.blockedBy?.[0]?.inventoryItemId).toBe(jamesonId);
  });

  it('AC-5: guest menu shows out_of_stock and never leaks blockedBy', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const seat = await seatByLabel(dataSource, 'T2');
    const guestCookie = await startGuest(app, seat.qr);
    const menuRes = await asGuest(app, 'get', '/menu', guestCookie).expect(200);
    const beer = (menuRes.body.data.items as Array<{ id: string; availableNow: boolean; unavailableReason: string | null }>).find(
      (item) => item.id === beerItemId,
    );
    expect(beer).toMatchObject({ availableNow: false, unavailableReason: 'out_of_stock' });
    expect(JSON.stringify(menuRes.body)).not.toContain('blockedBy');
  });

  it('AC-6: staff and guest orders for a blocked variant return 409 ITEM_UNAVAILABLE out_of_stock with no rows written', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);
    const seat = await seatByLabel(dataSource, 'T2');
    const guestCookie = await startGuest(app, seat.qr);

    const countsBefore = await orderRowCounts();

    const staffRes = await placeOrder(visitId, variantV, 1).expect(409);
    expect(staffRes.body).toMatchObject({
      code: 'ITEM_UNAVAILABLE',
      data: { details: [{ variantId: variantV, reason: 'out_of_stock' }] },
    });

    const guestRes = await asGuest(app, 'post', '/orders', guestCookie)
      .send({ items: [{ variantId: variantV, quantity: 1 }] })
      .expect(409);
    expect(guestRes.body).toMatchObject({
      code: 'ITEM_UNAVAILABLE',
      data: { details: [{ variantId: variantV, reason: 'out_of_stock' }] },
    });

    expect(await orderRowCounts()).toEqual(countsBefore);
  });

  it('AC-7: depleting stock to 0 leaves earlier pending tickets untouched and rejects the next order (I-1)', async () => {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${jamesonId}/archive`)
      .set(bearer(managerToken))
      .expect(200);
    const jameson90Id = await createItem({ ...JAMESON, openingQty: '90' });
    await putRecipe(variantV, [{ inventoryItemId: jameson90Id, quantity: '45' }]);

    const visitId = await openSeatVisit('T1');
    const orderARes = await placeOrder(visitId, variantV, 1).expect(201);
    const orderA = orderARes.body.data as Order;

    await placeOrder(visitId, variantV, 1).expect(201);
    expect(await onHand(jameson90Id)).toBe('0.000');

    const reloadedA = await request(app.getHttpServer())
      .get(`/api/orders/${orderA.id}`)
      .set(bearer(staffToken))
      .expect(200);
    const ticketA = (reloadedA.body.data as Order).tickets[0];
    expect(ticketA?.status).toBe('pending');
    expect(ticketA?.items[0]?.cancelledAt).toBeNull();

    const cancelRows: Array<{ count: string }> = await dataSource.query(
      `SELECT COUNT(*)::text AS count FROM inventory_transaction WHERE inventory_item_id = $1 AND tx_type = 'cancel'`,
      [jameson90Id],
    );
    expect(cancelRows[0]?.count).toBe('0');

    const orderCRes = await placeOrder(visitId, variantV, 1).expect(409);
    expect(orderCRes.body).toMatchObject({
      code: 'ITEM_UNAVAILABLE',
      data: { details: [{ variantId: variantV, reason: 'out_of_stock' }] },
    });
  });

  it('AC-8: two concurrent orders competing for the last 45 ml result in one 201 and one 409 out_of_stock', async () => {
    const visit1 = await openSeatVisit('T1');
    const visit2 = await openSeatVisit('T2');

    const [res1, res2] = await Promise.all([
      placeOrder(visit1, variantV, 1),
      placeOrder(visit2, variantV, 1),
    ]);
    const sorted = [res1, res2].sort((a, b) => a.status - b.status);
    expect(sorted.map((res) => res.status)).toEqual([201, 409]);
    expect(sorted[1]?.body).toMatchObject({
      code: 'ITEM_UNAVAILABLE',
      data: { details: [{ variantId: variantV, reason: 'out_of_stock' }] },
    });
    expect(await onHand(jamesonId)).toBe('0.000');

    const usageRows: Array<{ count: string }> = await dataSource.query(
      `SELECT COUNT(*)::text AS count FROM inventory_transaction WHERE inventory_item_id = $1 AND tx_type = 'usage'`,
      [jamesonId],
    );
    expect(usageRows[0]?.count).toBe('1');
  });

  it('AC-9: depleting to 0 emits menu.availability_changed per affected item and stock.low out; 409 emits neither', async () => {
    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    const lowEvents: StockLowEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));
    socket.on('stock.low', (payload: StockLowEvent) => lowEvents.push(payload));

    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    await waitFor(() => availability.length >= 2 && lowEvents.length >= 1, 'AC-9 events');
    expect(availability).toEqual(
      expect.arrayContaining([
        {
          menuItemId: beerItemId,
          name: 'ช้างดราฟต์',
          isAvailable: false,
          reason: 'out_of_stock',
          autoVoided: [],
          notVoided: [],
        },
        {
          menuItemId: wItemId,
          name: 'โอลด์แฟชั่น',
          isAvailable: true,
          reason: null,
          autoVoided: [],
          notVoided: [],
        },
      ]),
    );
    expect(lowEvents).toEqual([
      {
        inventoryItemId: jamesonId,
        name: 'Jameson',
        quantityOnHand: '0.000',
        lowStockThreshold: '100.000',
        status: 'out',
      },
    ]);

    await placeOrder(visitId, variantV, 1).expect(409);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(availability).toHaveLength(2);
    expect(lowEvents).toHaveLength(1);
  });

  it('AC-10: voiding a pending line returns stock above 0 and emits menu.availability_changed available', async () => {
    const visitId = await openSeatVisit('T1');
    const orderRes = await placeOrder(visitId, variantV, 1).expect(201);
    const lineId = (orderRes.body.data as Order).tickets[0]?.items[0]?.id;
    if (!lineId) throw new Error('missing order item');

    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    await request(app.getHttpServer())
      .post(`/api/order-items/${lineId}/void`)
      .set(bearer(managerToken))
      .send({ reason: 'wrong_order' })
      .expect(200);

    await waitFor(() => availability.some((event) => event.menuItemId === beerItemId), 'AC-10 availability restore');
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
  });

  it('AC-11: crossing lowStockThreshold while still > 0 emits stock.low low for auto86 on and off, with no availability event', async () => {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${jamesonId}/archive`)
      .set(bearer(managerToken))
      .expect(200);
    const jameson145Id = await createItem({ ...JAMESON, openingQty: '145', lowStockThreshold: '100', auto86Enabled: true });
    const gin145Id = await createItem({
      name: 'Gin',
      category: 'A',
      unit: 'ml',
      containerName: null,
      containerSize: null,
      lowStockThreshold: '100',
      auto86Enabled: false,
      purchaseUnit: null,
      unitsPerPurchase: null,
      openingQty: '145',
      openingUnitCost: '1.0000',
    });
    const leo = await variantByName(dataSource, 'ลีโอขวด');
    await putRecipe(variantV, [{ inventoryItemId: jameson145Id, quantity: '45' }]);
    await putRecipe(leo.variantId, [{ inventoryItemId: gin145Id, quantity: '45' }]);

    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    const lowEvents: StockLowEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));
    socket.on('stock.low', (payload: StockLowEvent) => lowEvents.push(payload));

    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);
    await placeOrder(visitId, leo.variantId, 1).expect(201);

    await waitFor(() => lowEvents.length >= 2, 'AC-11 stock.low events');
    expect(lowEvents).toEqual(
      expect.arrayContaining([
        {
          inventoryItemId: jameson145Id,
          name: 'Jameson',
          quantityOnHand: '100.000',
          lowStockThreshold: '100.000',
          status: 'low',
        },
        {
          inventoryItemId: gin145Id,
          name: 'Gin',
          quantityOnHand: '100.000',
          lowStockThreshold: '100.000',
          status: 'low',
        },
      ]),
    );
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(availability).toHaveLength(0);
  });

  it('AC-18: manual mark-unavailable and mark-available emit reason sold_out and null', async () => {
    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    await request(app.getHttpServer())
      .post(`/api/menu/items/${beerItemId}/mark-unavailable`)
      .set(bearer(managerToken))
      .expect(200);
    await waitFor(() => availability.length >= 1, 'AC-18 mark-unavailable');
    expect(availability[0]).toMatchObject({
      menuItemId: beerItemId,
      isAvailable: false,
      reason: 'sold_out',
    });

    await request(app.getHttpServer())
      .post(`/api/menu/items/${beerItemId}/mark-available`)
      .set(bearer(managerToken))
      .expect(200);
    await waitFor(() => availability.length >= 2, 'AC-18 mark-available');
    expect(availability[1]).toMatchObject({
      menuItemId: beerItemId,
      isAvailable: true,
      reason: null,
    });
  });

  it('AC-19: turning auto86 off or archiving an item at <= 0 emits menu.availability_changed; patching at > 0 emits nothing', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, variantV, 1).expect(201);

    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    // (a) PATCH auto86Enabled false on item at 0
    await request(app.getHttpServer())
      .patch(`/api/inventory/items/${jamesonId}`)
      .set(bearer(managerToken))
      .send({
        name: 'Jameson',
        category: 'A',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700',
        lowStockThreshold: '100',
        auto86Enabled: false,
        purchaseUnit: null,
        unitsPerPurchase: null,
      })
      .expect(200);

    await waitFor(() => availability.length >= 2, 'AC-19 PATCH events');
    expect(availability).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ menuItemId: beerItemId, isAvailable: true, reason: null }),
        expect.objectContaining({ menuItemId: wItemId, isAvailable: true, reason: null }),
      ]),
    );

    // (b) Archive an item at 0
    availability.length = 0;
    const scotchId = await createItem({ ...JAMESON, name: 'Scotch', openingQty: '45' });
    const singha = await variantByName(dataSource, 'สิงห์ดราฟต์');
    await putRecipe(singha.variantId, [{ inventoryItemId: scotchId, quantity: '45' }]);
    await placeOrder(visitId, singha.variantId, 1).expect(201);
    await waitFor(() => availability.some((e) => e.menuItemId === singha.itemId && !e.isAvailable), 'Scotch depleted');

    availability.length = 0;
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${scotchId}/archive`)
      .set(bearer(managerToken))
      .expect(200);
    await waitFor(() => availability.some((e) => e.menuItemId === singha.itemId && e.isAvailable), 'AC-19 archive event');
    expect(availability).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ menuItemId: singha.itemId, isAvailable: true, reason: null }),
      ]),
    );

    // (c) PATCH an item at 45 (> 0) emits no availability event
    availability.length = 0;
    const vodkaId = await createItem({ ...JAMESON, name: 'Vodka', openingQty: '45' });
    const leo = await variantByName(dataSource, 'ลีโอขวด');
    await putRecipe(leo.variantId, [{ inventoryItemId: vodkaId, quantity: '45' }]);
    await request(app.getHttpServer())
      .patch(`/api/inventory/items/${vodkaId}`)
      .set(bearer(managerToken))
      .send({
        name: 'Vodka',
        category: 'A',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700',
        lowStockThreshold: '100',
        auto86Enabled: false,
        purchaseUnit: null,
        unitsPerPurchase: null,
      })
      .expect(200);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(availability).toHaveLength(0);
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

  function placeOrder(visitId: string, variantId: string, quantity: number): request.Test {
    return request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken))
      .send({ items: [{ variantId, quantity }] });
  }

  async function onHand(itemId: string): Promise<string> {
    const rows: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand::text FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    return rows[0]?.quantity_on_hand ?? '';
  }

  async function orderRowCounts(): Promise<{ orders: string; tickets: string; items: string; ledger: string }> {
    const [o, t, i, l] = await Promise.all([
      dataSource.query<Array<{ c: string }>>('SELECT COUNT(*)::text AS c FROM order_record'),
      dataSource.query<Array<{ c: string }>>('SELECT COUNT(*)::text AS c FROM order_ticket'),
      dataSource.query<Array<{ c: string }>>('SELECT COUNT(*)::text AS c FROM order_item'),
      dataSource.query<Array<{ c: string }>>('SELECT COUNT(*)::text AS c FROM inventory_transaction'),
    ]);
    return {
      orders: o[0]?.c ?? '',
      tickets: t[0]?.c ?? '',
      items: i[0]?.c ?? '',
      ledger: l[0]?.c ?? '',
    };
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
