import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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

const COUNTS = '/api/inventory/counts';

type Body = Record<string, unknown>;

interface CountLine {
  inventoryItemId: string;
  countedQty: string | null;
}

interface AvailabilityEvent {
  menuItemId: string;
  name: string;
  isAvailable: boolean;
  reason?: string | null;
  autoVoided: unknown[];
  notVoided: unknown[];
}

interface UnclearedClaimRow {
  id: string;
  inventory_item_id: string;
  menu_item_id: string;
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

describe('Stock claim per ingredient (e2e, BRIEF-114 AC 1-3 · DR-056)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerToken: string;
  let staffToken: string;
  let jamesonId: string;
  let xItemId: string;
  let xVariantId: string;
  let yItemId: string;
  let yVariantId: string;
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
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);

    jamesonId = await createItem(JAMESON);
    const x = await variantByName(dataSource, 'ช้างดราฟต์');
    xItemId = x.itemId;
    xVariantId = x.variantId;
    const y = await variantByName(dataSource, 'เนโกรนี');
    yItemId = y.itemId;
    yVariantId = y.variantId;

    await putRecipe(xVariantId, [{ inventoryItemId: jamesonId, quantity: '45' }]);
    await putRecipe(yVariantId, [{ inventoryItemId: jamesonId, quantity: '45' }]);
  });

  it('AC 1 + AC 2: one claim frees every menu sharing the ingredient, repeat on Y reuses it, and count settles once (655.000)', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, xVariantId, 1).expect(201);

    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));

    // AC 1: override X with claimedQty "700"
    const first = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: xItemId, claimedQty: '700' })
      .expect(200);

    expect(first.body.data.overrides).toHaveLength(1);
    expect(first.body.data.overrides[0]).toMatchObject({
      inventoryItemId: jamesonId,
      claimedQty: '700.000',
    });
    const firstId = first.body.data.overrides[0].id as string;

    const claimsAfterX = await unclearedClaims(jamesonId);
    expect(claimsAfterX).toHaveLength(1);
    expect(claimsAfterX[0]).toMatchObject({
      id: firstId,
      inventory_item_id: jamesonId,
      menu_item_id: xItemId,
      claimed_qty: '700.000',
    });

    const yDetail = await request(app.getHttpServer())
      .get(`/api/menu/items/${yItemId}`)
      .set(bearer(staffToken))
      .expect(200);
    expect(yDetail.body.data).toMatchObject({ availableNow: true, unavailableReason: null });
    const yVariant = (yDetail.body.data.variants as Array<{ id: string; blockedBy?: unknown[] }>).find(
      (variant) => variant.id === yVariantId,
    );
    expect(yVariant?.blockedBy).toBeUndefined();

    await placeOrder(visitId, yVariantId, 1).expect(201);

    await waitFor(
      () =>
        availability.some((event) => event.menuItemId === xItemId && event.isAvailable) &&
        availability.some((event) => event.menuItemId === yItemId && event.isAvailable),
      'AC 1 events for both X and Y',
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    const eventsBeforeY = availability.length;

    // AC 2: repeat override on Y returns X's row, writes no second row, emits no event, and count settles once
    const second = await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send({ menuItemId: yItemId, claimedQty: '700' })
      .expect(200);

    expect(second.body.data.overrides).toHaveLength(1);
    expect(second.body.data.overrides[0].id).toBe(firstId);
    expect(await unclearedClaims(jamesonId)).toHaveLength(1);

    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(availability).toHaveLength(eventsBeforeY);

    await putCount([{ inventoryItemId: jamesonId, countedQty: '0' }]).expect(200);
    const submitted = await submit().expect(200);
    const countId = submitted.body.data.id as string;
    await confirm(countId).expect(200);

    const unmet = await request(app.getHttpServer())
      .get('/api/inventory/overrides?status=unmet')
      .set(bearer(managerToken))
      .expect(200);
    const jamesonUnmet = (unmet.body.data.items as Array<{ inventoryItemId: string; unmetQty: string | null }>).filter(
      (row) => row.inventoryItemId === jamesonId,
    );
    expect(jamesonUnmet).toHaveLength(1);
    expect(jamesonUnmet[0]).toMatchObject({ inventoryItemId: jamesonId, unmetQty: '655.000' });
  });

  it('AC 3: parallel overrides on X and Y return equal overrides and create one uncleared claim', async () => {
    const visitId = await openSeatVisit('T1');
    await placeOrder(visitId, xVariantId, 1).expect(201);

    const [resX, resY] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/inventory/overrides')
        .set(bearer(staffToken))
        .send({ menuItemId: xItemId, claimedQty: '700' }),
      request(app.getHttpServer())
        .post('/api/inventory/overrides')
        .set(bearer(staffToken))
        .send({ menuItemId: yItemId, claimedQty: '700' }),
    ]);

    expect(resX.status).toBe(200);
    expect(resY.status).toBe(200);
    expect(resX.body.data.overrides).toHaveLength(1);
    expect(resY.body.data.overrides).toEqual(resX.body.data.overrides);
    expect(await unclearedClaims(jamesonId)).toHaveLength(1);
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

  function putCount(lines: CountLine[]): request.Test {
    return request(app.getHttpServer()).put(`${COUNTS}/current`).set(bearer(managerToken)).send({ lines });
  }

  function submit(): request.Test {
    return request(app.getHttpServer()).post(`${COUNTS}/current/submit`).set(bearer(managerToken));
  }

  function confirm(countId: string): request.Test {
    return request(app.getHttpServer()).post(`${COUNTS}/${countId}/confirm`).set(bearer(managerToken));
  }

  async function unclearedClaims(itemId: string): Promise<UnclearedClaimRow[]> {
    return await dataSource.query(
      `SELECT id, inventory_item_id, menu_item_id,
              system_qty::text, claimed_qty::text, status, cleared_at
       FROM stock_override
       WHERE inventory_item_id = $1 AND cleared_at IS NULL
       ORDER BY created_at ASC`,
      [itemId],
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
