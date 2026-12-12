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

const UNKNOWN_ITEM_ID = '99999999-9999-4999-8999-999999999999';

type Body = Record<string, unknown>;

interface OpenRow {
  id: string;
  inventory_item_id: string;
  opened_by: string;
  client_key: string;
  container_size_snapshot: string;
  used_since_previous: string | null;
  missing: string | null;
  missing_pct: string | null;
  over_threshold: boolean;
  sold_beyond: boolean;
  undone_at: Date | null;
}

interface LedgerRow {
  tx_type: string;
  delta_quantity: string;
  reason: string | null;
  unit_cost_snapshot: string | null;
  reference_type: string | null;
  reference_id: string | null;
  created_by: string | null;
}

interface OverrideRow {
  menu_item_id: string;
  status: string;
  unmet_qty: string | null;
  resolved_by_type: string | null;
  resolved_by_id: string | null;
  cleared_at: Date | null;
}

interface AvailabilityEvent {
  menuItemId: string;
  isAvailable: boolean;
  reason?: string | null;
}

interface LowEvent {
  inventoryItemId: string;
  status: string;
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

function item(name: string, overrides: Body = {}): Body {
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
    ...overrides,
  };
}

describe('Stock container open + undo (e2e, BRIEF-094 AC 1-11, 17, 18)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let managerToken: string;
  let staffId: string;
  let staffToken: string;
  let beer: { itemId: string; variantId: string };
  let singha: { itemId: string; variantId: string };
  let leo: { itemId: string; variantId: string };
  let negroni: { itemId: string; variantId: string };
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
    const ownerId = await insertStaff(dataSource, 'Owner O', 'เจ้าของ');
    const managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    ownerToken = (await staffSession(app, ownerId)).accessToken;
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    beer = await variantByName(dataSource, 'ช้างดราฟต์');
    singha = await variantByName(dataSource, 'สิงห์ดราฟต์');
    leo = await variantByName(dataSource, 'ลีโอขวด');
    negroni = await variantByName(dataSource, 'เนโกรนี');
  });

  it('AC 1: a first open stores one row with nulls and writes no ledger row', async () => {
    const jameson = await createItem(item('Jameson'));
    const response = await open(jameson, randomUUID()).expect(200);

    expect(response.body.data).toEqual({ id: expect.any(String), openedAt: expect.any(String), previous: null });
    const rows = await openRows(jameson);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: response.body.data.id,
      opened_by: staffId,
      container_size_snapshot: '700.000',
      used_since_previous: null,
      missing: null,
      missing_pct: null,
      over_threshold: false,
      sold_beyond: false,
      undone_at: null,
    });
    expect(await ledgerRows(jameson, 'loss')).toEqual([]);
    expect(await onHand(jameson)).toBe('2100.000');
  });

  it('AC 2: 600 used of 700 → missing 100 (14.29 %), over threshold, one loss row', async () => {
    const jameson = await createItem(item('Jameson'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 12);

    const response = await open(jameson, randomUUID()).expect(200);

    expect(response.body.data.previous).toEqual({
      used: '600.000',
      size: '700.000',
      missing: '100.000',
      pct: '14.29',
      overThreshold: true,
      soldBeyond: false,
    });
    const stored = (await openRows(jameson)).find((row) => row.id === response.body.data.id);
    expect(stored).toMatchObject({
      used_since_previous: '600.000',
      missing: '100.000',
      missing_pct: '14.29',
      over_threshold: true,
      sold_beyond: false,
    });
    expect(await ledgerRows(jameson, 'loss')).toEqual([
      {
        tx_type: 'loss',
        delta_quantity: '-100.000',
        reason: null,
        unit_cost_snapshot: '1.0000',
        reference_type: 'container_open',
        reference_id: response.body.data.id,
        created_by: staffId,
      },
    ]);
    expect(await onHand(jameson)).toBe('1400.000');
  });

  it('AC 3: 660 used of 700 → missing 40 (5.71 %), not over threshold', async () => {
    const jameson = await createItem(item('Jameson'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await putRecipe(negroni.variantId, [{ inventoryItemId: jameson, quantity: '10' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 13);
    await pour(negroni.variantId, 1);

    const response = await open(jameson, randomUUID()).expect(200);

    expect(response.body.data.previous).toEqual({
      used: '660.000',
      size: '700.000',
      missing: '40.000',
      pct: '5.71',
      overThreshold: false,
      soldBeyond: false,
    });
    expect((await ledgerRows(jameson, 'loss')).map((row) => row.delta_quantity)).toEqual(['-40.000']);
  });

  it('AC 4: 900 used of 700 → sold beyond, nothing missing, no loss row', async () => {
    const jameson = await createItem(item('Jameson'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 18);

    const response = await open(jameson, randomUUID()).expect(200);

    expect(response.body.data.previous).toEqual({
      used: '900.000',
      size: '700.000',
      missing: '0.000',
      pct: '0.00',
      overThreshold: false,
      soldBeyond: true,
    });
    expect(await ledgerRows(jameson, 'loss')).toEqual([]);
  });

  it('AC 5: comps and voids after accept count as used; a void while pending counts 0', async () => {
    const jameson = await createItem(item('Jameson'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    const visitId = await openSeatVisit('T1');
    const orders: Order[] = [];
    for (let index = 0; index < 12; index += 1) orders.push(await placeOrder(visitId, beer.variantId));
    await request(app.getHttpServer())
      .post(`/api/order-items/${lineOf(orders[0])}/comp`)
      .set(bearer(managerToken))
      .send({ reason: 'special_service' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/tickets/${orders[10]?.tickets[0]?.id}/accept`)
      .set(bearer(managerToken))
      .expect(200);
    await voidLine(lineOf(orders[10])).expect(200);
    await voidLine(lineOf(orders[11])).expect(200);

    const response = await open(jameson, randomUUID()).expect(200);

    expect(response.body.data.previous).toMatchObject({ used: '550.000', missing: '150.000', pct: '21.43' });
  });

  it('AC 6: the same clientKey replays in sequence and at once; on another item it is 409', async () => {
    const jameson = await createItem(item('Jameson'));
    const gin = await createItem(item('Gin'));
    const k1 = randomUUID();
    const first = await open(jameson, k1).expect(200);
    const again = await open(jameson, k1).expect(200);
    expect(again.body.data).toEqual(first.body.data);
    expect(await openRows(jameson)).toHaveLength(1);

    const k3 = randomUUID();
    const [a, b] = await Promise.all([open(jameson, k3), open(jameson, k3)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body.data).toEqual(a.body.data);
    expect(await openRows(jameson)).toHaveLength(2);
    expect(await ledgerRows(jameson, 'loss')).toHaveLength(1);

    const reused = await open(gin, k1).expect(409);
    expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await openRows(gin)).toHaveLength(0);
  });

  it('AC 7: no container or category C → 400, archived → 409, unknown → 404', async () => {
    const tonic = await createItem(item('Tonic', { containerName: null, containerSize: null }));
    const lime = await createItem(LIME);
    const vodka = await createItem(item('Vodka'));
    await request(app.getHttpServer()).post(`/api/inventory/items/${vodka}/archive`).set(bearer(managerToken)).expect(200);

    expect((await open(tonic, randomUUID()).expect(400)).body.code).toBe('VALIDATION_ERROR');
    expect((await open(lime, randomUUID()).expect(400)).body.code).toBe('VALIDATION_ERROR');
    expect((await open(vodka, randomUUID()).expect(409)).body.code).toBe('INVENTORY_ITEM_ARCHIVED');
    expect((await open(UNKNOWN_ITEM_ID, randomUUID()).expect(404)).body.code).toBe('NOT_FOUND');
  });

  it('AC 8: overrides resolve met / unmet at an open with a previous; a first open leaves them open', async () => {
    const itemA = await createItem(item('Item A', { openingQty: '600' }));
    const itemB = await createItem(item('Item B', { openingQty: '650' }));
    const itemC = await createItem(item('Item C', { openingQty: '600' }));
    await putRecipe(beer.variantId, [{ inventoryItemId: itemA, quantity: '50' }]);
    await putRecipe(singha.variantId, [{ inventoryItemId: itemC, quantity: '50' }]);
    await putRecipe(leo.variantId, [{ inventoryItemId: itemB, quantity: '50' }]);

    await open(itemA, randomUUID()).expect(200);
    await pour(beer.variantId, 12);
    await override(beer.itemId, '30');
    await adjust(itemA, { direction: 'in', qty: '100', reason: 'other', note: 'พบของ', clientKey: randomUUID() }).expect(201);
    const openA = await open(itemA, randomUUID()).expect(200);
    expect(openA.body.data.previous).toMatchObject({ missing: '100.000', pct: '14.29' });

    await open(itemB, randomUUID()).expect(200);
    await pour(leo.variantId, 13);
    await override(leo.itemId);
    await adjust(itemB, { direction: 'in', qty: '100', reason: 'other', note: 'พบของ', clientKey: randomUUID() }).expect(201);
    const openB = await open(itemB, randomUUID()).expect(200);
    expect(openB.body.data.previous).toMatchObject({ missing: '50.000', pct: '7.14' });

    await open(itemC, randomUUID()).expect(200);
    await pour(singha.variantId, 12);
    await override(singha.itemId);
    await adjust(itemC, { direction: 'in', qty: '100', reason: 'other', note: 'พบของ', clientKey: randomUUID() }).expect(201);
    const openC = await open(itemC, randomUUID()).expect(200);
    expect(openC.body.data.previous).toMatchObject({ missing: '100.000', pct: '14.29' });

    expect(await overrideRows(beer.itemId)).toEqual([
      expect.objectContaining({ status: 'unmet', unmet_qty: '30.000', resolved_by_type: 'container_open', resolved_by_id: openA.body.data.id }),
    ]);
    expect(await overrideRows(singha.itemId)).toEqual([
      expect.objectContaining({ status: 'unmet', unmet_qty: '100.000', resolved_by_type: 'container_open', resolved_by_id: openC.body.data.id }),
    ]);
    expect(await overrideRows(leo.itemId)).toEqual([
      expect.objectContaining({ status: 'met', unmet_qty: null, resolved_by_type: 'container_open', resolved_by_id: openB.body.data.id }),
    ]);

    const gin = await createItem(item('Gin', { openingQty: '50' }));
    await putRecipe(negroni.variantId, [{ inventoryItemId: gin, quantity: '50' }]);
    await pour(negroni.variantId, 1);
    await override(negroni.itemId);
    await open(gin, randomUUID()).expect(200);
    expect(await overrideRows(negroni.itemId)).toEqual([
      expect.objectContaining({ status: 'open', unmet_qty: null, resolved_by_type: null, resolved_by_id: null }),
    ]);
  });

  it('AC 9: undo by the opener within 5 s puts back the open, overrides and stock', async () => {
    const jameson = await createItem(item('Jameson', { openingQty: '600' }));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 12);
    await override(beer.itemId);
    const k2 = await open(jameson, randomUUID()).expect(200);
    expect(await onHand(jameson)).toBe('-100.000');
    expect((await overrideRows(beer.itemId))[0]).toMatchObject({ status: 'unmet', unmet_qty: '100.000' });

    const undone = await undo(k2.body.data.id, staffToken).expect(200);

    expect(undone.body.data).toEqual({ id: k2.body.data.id, undoneAt: expect.any(String) });
    expect((await openRows(jameson)).find((row) => row.id === k2.body.data.id)?.undone_at).not.toBeNull();
    expect((await overrideRows(beer.itemId))[0]).toMatchObject({
      status: 'open',
      unmet_qty: null,
      resolved_by_type: null,
      resolved_by_id: null,
    });
    expect((await ledgerRows(jameson, 'loss')).map((row) => [row.delta_quantity, row.reason, row.reference_id])).toEqual([
      ['-100.000', null, k2.body.data.id],
      ['100.000', 'undo', k2.body.data.id],
    ]);
    expect(await onHand(jameson)).toBe('0.000');

    const k3 = await open(jameson, randomUUID()).expect(200);
    expect(k3.body.data.previous).toMatchObject({ used: '600.000', missing: '100.000' });
  });

  it('AC 10: undo after 5 s, by someone else, of an older open → refused; a repeat undo replays', async () => {
    const jameson = await createItem(item('Jameson', { openingQty: '600' }));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    const k1 = await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 12);
    const k2 = await open(jameson, randomUUID()).expect(200);

    expect((await undo(k2.body.data.id, managerToken).expect(403)).body.code).toBe('FORBIDDEN');
    expect((await undo(k1.body.data.id, staffToken).expect(409)).body.code).toBe('UNDO_WINDOW_EXPIRED');
    const first = await undo(k2.body.data.id, staffToken).expect(200);
    const second = await undo(k2.body.data.id, staffToken).expect(200);
    expect(second.body.data).toEqual(first.body.data);

    const k3 = await open(jameson, randomUUID()).expect(200);
    await dataSource.query(`UPDATE container_open SET opened_at = opened_at - interval '6 seconds' WHERE id = $1`, [
      k3.body.data.id,
    ]);
    expect((await undo(k3.body.data.id, staffToken).expect(409)).body.code).toBe('UNDO_WINDOW_EXPIRED');
  });

  it('AC 11a: an in adjust from 0 clears overrides and emits availability, no stock.low', async () => {
    const jameson = await createItem(item('Jameson', { openingQty: '700' }));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 14);
    await override(beer.itemId);
    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    const low: LowEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));
    socket.on('stock.low', (payload: LowEvent) => low.push(payload));

    await adjust(jameson, { direction: 'in', qty: '100', reason: 'other', note: 'พบของ', clientKey: randomUUID() }).expect(201);

    await waitFor(() => availability.some((event) => event.menuItemId === beer.itemId), 'AC 11a availability');
    expect(availability.find((event) => event.menuItemId === beer.itemId)).toMatchObject({ isAvailable: true });
    expect((await overrideRows(beer.itemId))[0]?.cleared_at).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(low).toEqual([]);
  });

  it('AC 11b: an open whose loss takes stock to 0 emits stock.low out and availability', async () => {
    const jameson = await createItem(item('Jameson', { openingQty: '700' }));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 12);
    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    const low: LowEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));
    socket.on('stock.low', (payload: LowEvent) => low.push(payload));

    await open(jameson, randomUUID()).expect(200);

    await waitFor(() => low.length > 0 && availability.length > 0, 'AC 11b events');
    expect(low).toEqual([expect.objectContaining({ inventoryItemId: jameson, status: 'out' })]);
    expect(availability.find((event) => event.menuItemId === beer.itemId)).toMatchObject({
      isAvailable: false,
      reason: 'out_of_stock',
    });
    expect(await onHand(jameson)).toBe('0.000');
  });

  it('AC 17: the loss threshold is read and changed through venue settings and used by the open', async () => {
    const patched = await patchVenue({ lossThresholdPct: '12.5' }).expect(200);
    expect(patched.body.data.lossThresholdPct).toBe('12.50');
    expect((await patchVenue({ lossThresholdPct: '101' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
    const read = await request(app.getHttpServer()).get('/api/venue').set(bearer(staffToken)).expect(200);
    expect(read.body.data.lossThresholdPct).toBe('12.50');

    await patchVenue({ lossThresholdPct: '15' }).expect(200);
    const jameson = await createItem(item('Jameson'));
    await putRecipe(beer.variantId, [{ inventoryItemId: jameson, quantity: '50' }]);
    await open(jameson, randomUUID()).expect(200);
    await pour(beer.variantId, 12);
    const response = await open(jameson, randomUUID()).expect(200);
    expect(response.body.data.previous).toMatchObject({ pct: '14.29', overThreshold: false });
  });

  it('AC 18: a session with no group cannot open', async () => {
    const jameson = await createItem(item('Jameson'));
    const noGroupId = await insertStaff(dataSource, 'NoGroup', null);
    const noGroupToken = (await staffSession(app, noGroupId)).accessToken;
    const forbidden = await request(app.getHttpServer())
      .post(`/api/inventory/items/${jameson}/open`)
      .set(bearer(noGroupToken))
      .send({ clientKey: randomUUID() })
      .expect(403);
    expect(forbidden.body.code).toBe('FORBIDDEN');
    expect(await openRows(jameson)).toHaveLength(0);
  });

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function open(itemId: string, clientKey: string): request.Test {
    return request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/open`)
      .set(bearer(staffToken))
      .send({ clientKey });
  }

  function undo(openId: string, token: string): request.Test {
    return request(app.getHttpServer()).delete(`/api/inventory/opens/${openId}`).set(bearer(token));
  }

  function adjust(itemId: string, body: Body): request.Test {
    return request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/adjustments`)
      .set(bearer(managerToken))
      .send(body);
  }

  function patchVenue(body: Body): request.Test {
    return request(app.getHttpServer()).patch('/api/venue/settings').set(bearer(ownerToken)).send(body);
  }

  async function override(menuItemId: string, claimedQty?: string): Promise<void> {
    await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send(claimedQty === undefined ? { menuItemId } : { menuItemId, claimedQty })
      .expect(200);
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

  async function placeOrder(visitId: string, variantId: string): Promise<Order> {
    const res = await request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken))
      .send({ items: [{ variantId, quantity: 1 }] })
      .expect(201);
    return res.body.data as Order;
  }

  /** n orders of one unit each, on table T2 so AC 5 keeps T1 for its own lines. */
  async function pour(variantId: string, count: number): Promise<void> {
    const visitId = await visitOn('T2');
    for (let index = 0; index < count; index += 1) await placeOrder(visitId, variantId);
  }

  async function visitOn(label: string): Promise<string> {
    const rows: Array<{ id: string }> = await dataSource.query(
      `SELECT v.id FROM visit v JOIN table_seat s ON s.id = v.table_seat_id WHERE s.label = $1 AND v.state IN ('open', 'active', 'idle')`,
      [label],
    );
    return rows[0]?.id ?? (await openSeatVisit(label));
  }

  function lineOf(order: Order | undefined): string {
    const id = order?.tickets[0]?.items[0]?.id;
    if (!id) throw new Error('order line missing');
    return id;
  }

  function voidLine(lineId: string): request.Test {
    return request(app.getHttpServer())
      .post(`/api/order-items/${lineId}/void`)
      .set(bearer(managerToken))
      .send({ reason: 'spoiled' });
  }

  async function onHand(itemId: string): Promise<string> {
    const rows: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand::text FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    return rows[0]?.quantity_on_hand ?? '';
  }

  async function openRows(itemId: string): Promise<OpenRow[]> {
    return await dataSource.query(
      `SELECT id, inventory_item_id, opened_by, client_key, container_size_snapshot::text,
              used_since_previous::text, missing::text, missing_pct::text, over_threshold, sold_beyond, undone_at
       FROM container_open WHERE inventory_item_id = $1 ORDER BY opened_at, id`,
      [itemId],
    );
  }

  async function ledgerRows(itemId: string, txType: string): Promise<LedgerRow[]> {
    return await dataSource.query(
      `SELECT tx_type, delta_quantity::text, reason, unit_cost_snapshot::text, reference_type, reference_id, created_by
       FROM inventory_transaction WHERE inventory_item_id = $1 AND tx_type = $2 ORDER BY created_at, delta_quantity`,
      [itemId, txType],
    );
  }

  async function overrideRows(menuItemId: string): Promise<OverrideRow[]> {
    return await dataSource.query(
      `SELECT menu_item_id, status, unmet_qty::text, resolved_by_type, resolved_by_id, cleared_at
       FROM stock_override WHERE menu_item_id = $1 ORDER BY created_at`,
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
