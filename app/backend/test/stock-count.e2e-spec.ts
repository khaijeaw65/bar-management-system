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

type Body = Record<string, unknown>;
type CountLine = { inventoryItemId: string; countedQty: string | null };
type Variant = { itemId: string; variantId: string };

interface CountRow {
  tx_type: string;
  delta_quantity: string;
  reason: string | null;
  unit_cost_snapshot: string | null;
  reference_type: string | null;
  reference_id: string | null;
  created_by: string | null;
}

interface OverrideRow {
  inventory_item_id: string;
  status: string;
  unmet_qty: string | null;
  resolved_by_type: string | null;
  resolved_by_id: string | null;
  cleared_at: Date | null;
}

interface AvailabilityEvent {
  menuItemId: string;
  isAvailable: boolean;
}

interface StockLowEvent {
  inventoryItemId: string;
  status: string;
}

interface Fixture {
  jameson: string;
  gin: string;
  lime: string;
  rum: string;
}

const COUNTS = '/api/inventory/counts';

function stockItem(name: string, overrides: Body = {}): Body {
  return {
    name,
    category: 'A',
    unit: 'ml',
    containerName: null,
    containerSize: null,
    lowStockThreshold: null,
    auto86Enabled: true,
    purchaseUnit: null,
    unitsPerPurchase: null,
    ...overrides,
  };
}

const JAMESON = stockItem('Jameson', {
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: '100',
  openingQty: '1000',
  openingUnitCost: '1.0000',
});
const GIN = stockItem('Gin', { lowStockThreshold: '400', auto86Enabled: false, openingQty: '500', openingUnitCost: '2.0000' });
const LIME = stockItem('Lime', { category: 'C', unit: 'piece', auto86Enabled: false });
const RUM = stockItem('Rum');
const SYRUP = stockItem('Syrup', { category: 'B', auto86Enabled: false, openingQty: '100', openingUnitCost: '0.5000' });

describe('Stock count (e2e, BRIEF-096 AC 1-17)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerId: string;
  let managerToken: string;
  let staffToken: string;
  let beer: Variant;
  let singha: Variant;
  let leo: Variant;
  let negroni: Variant;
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
    managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);
    beer = await variantByName(dataSource, 'ช้างดราฟต์');
    singha = await variantByName(dataSource, 'สิงห์ดราฟต์');
    leo = await variantByName(dataSource, 'ลีโอขวด');
    negroni = await variantByName(dataSource, 'เนโกรนี');
  });

  async function fixture(): Promise<Fixture> {
    const jameson = await createItem(JAMESON);
    const gin = await createItem(GIN);
    const lime = await createItem(LIME);
    const rum = await createItem(RUM);
    await archive(rum);
    return { jameson, gin, lime, rum };
  }

  /** AC 6 / AC 9 base: draft [Jameson 980, Gin 480], submitted. */
  async function submittedCount(f: Fixture): Promise<string> {
    await putCount([line(f.jameson, '980'), line(f.gin, '480')]).expect(200);
    const res = await submit().expect(200);
    return res.body.data.id as string;
  }

  it('AC 1: the first PUT creates a blind draft owned by the caller, lines ordered by name', async () => {
    const f = await fixture();

    const res = await putCount([line(f.jameson, '980'), line(f.gin, null)]).expect(200);

    expect(res.body.data).toEqual({
      id: expect.any(String),
      status: 'draft',
      countedBy: { staffId: managerId, displayName: 'Manager M' },
      lines: [
        { inventoryItemId: f.gin, name: 'Gin', unit: 'ml', countedQty: null },
        { inventoryItemId: f.jameson, name: 'Jameson', unit: 'ml', countedQty: '980.000' },
      ],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/systemQty|quantityOnHand/);
    const rows: Array<{ id: string; counted_by: string; status: string }> = await dataSource.query(
      `SELECT id, counted_by, status FROM stock_count`,
    );
    expect(rows).toEqual([{ id: res.body.data.id, counted_by: managerId, status: 'draft' }]);
  });

  it('AC 2: a later PUT replaces the draft line set and keeps the id', async () => {
    const f = await fixture();
    const first = await putCount([line(f.jameson, '980'), line(f.gin, null)]).expect(200);
    const id = first.body.data.id as string;

    const changed = await putCount([line(f.jameson, '970'), line(f.gin, '480')]).expect(200);
    expect(changed.body.data).toMatchObject({
      id,
      lines: [
        { inventoryItemId: f.gin, countedQty: '480.000' },
        { inventoryItemId: f.jameson, countedQty: '970.000' },
      ],
    });

    const blanked = await putCount([line(f.jameson, null), line(f.gin, '480')]).expect(200);
    expect(blanked.body.data.lines).toEqual([
      { inventoryItemId: f.gin, name: 'Gin', unit: 'ml', countedQty: '480.000' },
      { inventoryItemId: f.jameson, name: 'Jameson', unit: 'ml', countedQty: null },
    ]);

    const removed = await putCount([line(f.jameson, '970')]).expect(200);
    expect(removed.body.data).toMatchObject({ id, lines: [{ inventoryItemId: f.jameson, countedQty: '970.000' }] });
    expect(removed.body.data.lines).toHaveLength(1);
    expect(await countRows()).toBe(1);
  });

  it('AC 3: uncountable, unknown, duplicate, negative and oversized line sets are 400 and leave the draft unchanged', async () => {
    const f = await fixture();
    const draft = (await putCount([line(f.jameson, '980'), line(f.gin, null)]).expect(200)).body.data;

    const invalid: CountLine[][] = [
      [line(f.lime, '3')],
      [line(f.rum, '5')],
      [line(randomUUID(), '1')],
      [line(f.jameson, '1'), line(f.jameson, '2')],
      [line(f.jameson, '-1')],
      Array.from({ length: 501 }, () => line(randomUUID(), '1')),
    ];
    for (const lines of invalid) {
      const res = await putCount(lines).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }

    const current = await getCurrent().expect(200);
    expect(current.body.data).toEqual(draft);
  });

  it('AC 4: GET current returns null, the draft, then the variance', async () => {
    const f = await fixture();
    expect((await getCurrent().expect(200)).body.data).toBeNull();

    const draft = (await putCount([line(f.jameson, '980'), line(f.gin, '480')]).expect(200)).body.data;
    expect((await getCurrent().expect(200)).body.data).toEqual(draft);

    const variance = (await submit().expect(200)).body.data;
    expect((await getCurrent().expect(200)).body.data).toEqual(variance);
    expect(variance.status).toBe('submitted');
  });

  it('AC 5: two first PUTs at once share one draft', async () => {
    const f = await fixture();

    const [a, b] = await Promise.all([
      putCount([line(f.jameson, '980')]),
      putCount([line(f.gin, '480')]),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.data.id).toBe(b.body.data.id);
    expect(await countRows()).toBe(1);
  });

  it('AC 6: submit freezes system qty and returns the variance of counted lines only', async () => {
    const f = await fixture();
    const syrup = await createItem(SYRUP);
    await putCount([line(f.jameson, '980'), line(f.gin, '480'), line(syrup, null)]).expect(200);

    const res = await submit().expect(200);

    expect(res.body.data).toEqual({
      id: expect.any(String),
      status: 'submitted',
      submittedAt: expect.any(String),
      lines: [
        {
          inventoryItemId: f.gin,
          name: 'Gin',
          unit: 'ml',
          countedQty: '480.000',
          systemQty: '500.000',
          difference: '-20.000',
          differenceValue: '-40.00',
        },
        {
          inventoryItemId: f.jameson,
          name: 'Jameson',
          unit: 'ml',
          countedQty: '980.000',
          systemQty: '1000.000',
          difference: '-20.000',
          differenceValue: '-20.00',
        },
      ],
      totalDifferenceValue: '-60.00',
    });
    const lines: Array<{ inventory_item_id: string; system_qty: string | null }> = await dataSource.query(
      `SELECT inventory_item_id, system_qty::text FROM stock_count_line WHERE count_id = $1 ORDER BY system_qty`,
      [res.body.data.id],
    );
    expect(lines).toEqual(
      expect.arrayContaining([
        { inventory_item_id: f.gin, system_qty: '500.000' },
        { inventory_item_id: f.jameson, system_qty: '1000.000' },
        { inventory_item_id: syrup, system_qty: null },
      ]),
    );
  });

  it('AC 7: submit again replays the same variance', async () => {
    const f = await fixture();
    await putCount([line(f.jameson, '980'), line(f.gin, '480')]).expect(200);
    const first = await submit().expect(200);

    const again = await submit().expect(200);

    expect(again.body.data).toEqual(first.body.data);
  });

  it('AC 7: two submits at once both return one variance, written once', async () => {
    const f = await fixture();
    await putCount([line(f.jameson, '980'), line(f.gin, '480')]).expect(200);

    const [a, b] = await Promise.all([submit(), submit()]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.data).toEqual(b.body.data);
    expect(a.body.data.lines.map((row: { systemQty: string }) => row.systemQty)).toEqual(['500.000', '1000.000']);
  });

  it('AC 7: submit with only blank lines is 400, with no current count 404', async () => {
    const f = await fixture();
    expect((await submit().expect(404)).body.code).toBe('NOT_FOUND');

    await putCount([line(f.jameson, null), line(f.gin, null)]).expect(200);
    expect((await submit().expect(400)).body.code).toBe('VALIDATION_ERROR');
    expect((await getCurrent().expect(200)).body.data.status).toBe('draft');
  });

  it('AC 7: a counted item archived since the PUT makes submit 400 and the count stays an editable draft', async () => {
    const f = await fixture();
    await putCount([line(f.gin, '480')]).expect(200);
    await archive(f.gin);

    const res = await submit().expect(400);

    expect(res.body).toMatchObject({ code: 'VALIDATION_ERROR', message: 'รายการนี้นับไม่ได้' });
    expect((await getCurrent().expect(200)).body.data.status).toBe('draft');
    const edited = await putCount([line(f.jameson, '980')]).expect(200);
    expect(edited.body.data.status).toBe('draft');
  });

  it('AC 8: PUT while a count is submitted is 409', async () => {
    const f = await fixture();
    await submittedCount(f);

    const res = await putCount([line(f.jameson, '1')]).expect(409);

    expect(res.body).toMatchObject({ code: 'CONFLICT', message: 'มีการนับที่รอยืนยันอยู่' });
  });

  it('AC 9: confirm writes count rows by the frozen difference on top of sales made after submit', async () => {
    const f = await fixture();
    const countId = await submittedCount(f);
    await putRecipe(beer.variantId, [{ inventoryItemId: f.jameson, quantity: '50' }]);
    await pour('T1', beer.variantId, 2);
    expect(await onHand(f.jameson)).toBe('900.000');

    const res = await confirm(countId).expect(200);

    expect(res.body.data).toEqual({
      id: countId,
      status: 'confirmed',
      confirmedAt: expect.any(String),
      applied: 2,
      totalDifferenceValue: '-60.00',
    });
    expect(await countLedger(f.jameson)).toEqual([
      {
        tx_type: 'count',
        delta_quantity: '-20.000',
        reason: null,
        unit_cost_snapshot: '1.0000',
        reference_type: 'stock_count',
        reference_id: countId,
        created_by: managerId,
      },
    ]);
    expect(await countLedger(f.gin)).toEqual([
      expect.objectContaining({ delta_quantity: '-20.000', unit_cost_snapshot: '2.0000', reference_id: countId }),
    ]);
    expect(await onHand(f.jameson)).toBe('880.000');
    expect(await onHand(f.gin)).toBe('480.000');
  });

  it('AC 9: an order and the confirm at once still end at on-hand + difference', async () => {
    const f = await fixture();
    const countId = await submittedCount(f);
    await putRecipe(beer.variantId, [{ inventoryItemId: f.jameson, quantity: '50' }]);
    const visitId = await openSeatVisit('T1');

    const [order, confirmed] = await Promise.all([placeOrder(visitId, beer.variantId), confirm(countId)]);

    expect(order.status).toBe(201);
    expect(confirmed.status).toBe(200);
    expect(await onHand(f.jameson)).toBe('930.000');
  });

  it('AC 10: confirm replays the stored result, also after the average cost changed', async () => {
    const f = await fixture();
    const countId = await submittedCount(f);
    const first = await confirm(countId).expect(200);
    await dataSource.query(`UPDATE inventory_item SET average_cost = 3 WHERE id = $1`, [f.jameson]);

    const again = await confirm(countId).expect(200);

    expect(again.body.data).toEqual(first.body.data);
    expect(again.body.data.totalDifferenceValue).toBe('-60.00');
    expect(await countLedgerTotal(countId)).toBe(2);
  });

  it('AC 10: two confirms at once write one set of rows', async () => {
    const f = await fixture();
    const countId = await submittedCount(f);

    const [a, b] = await Promise.all([confirm(countId), confirm(countId)]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.data).toEqual(b.body.data);
    expect(await countLedgerTotal(countId)).toBe(2);
    expect(await onHand(f.jameson)).toBe('980.000');
  });

  it('AC 10: confirming a draft is 409 and an unknown id 404', async () => {
    const f = await fixture();
    const draftId = (await putCount([line(f.jameson, '980')]).expect(200)).body.data.id as string;

    expect((await confirm(draftId).expect(409)).body.code).toBe('INVALID_STATE_TRANSITION');
    expect((await confirm(randomUUID()).expect(404)).body.code).toBe('NOT_FOUND');
  });

  it('AC 11: confirm settles claims on counted items, measured from the claim', async () => {
    const k = await claimFixture();

    const countId = await countAndConfirm(k);

    const overrides = await overrideRows();
    expect(overrides).toEqual([
      expect.objectContaining({ inventory_item_id: k.k1, status: 'unmet', unmet_qty: '60.000' }),
      expect.objectContaining({ inventory_item_id: k.k2, status: 'met', unmet_qty: null }),
      expect.objectContaining({ inventory_item_id: k.k3, status: 'unmet', unmet_qty: '100.000' }),
      expect.objectContaining({ inventory_item_id: k.k4, status: 'unmet', unmet_qty: '60.000' }),
      expect.objectContaining({ inventory_item_id: k.k5, status: 'met', unmet_qty: null }),
    ]);
    for (const row of overrides) {
      expect(row).toMatchObject({ resolved_by_type: 'count', resolved_by_id: countId });
    }
    expect(overrides.find((row) => row.inventory_item_id === k.k4)?.cleared_at).not.toBeNull();
    expect(await countLedger(k.k5)).toEqual([]);
    expect(await countLedgerTotal(countId)).toBe(4);
  });

  it('AC 12: a confirm that lifts stock above 0 and crosses a warning level emits both events after commit', async () => {
    const f = await fixture();
    await putRecipe(beer.variantId, [{ inventoryItemId: f.jameson, quantity: '45' }]);
    await adjust(f.jameson, 'out', '1000');
    await override(beer.itemId);
    await pour('T1', beer.variantId, 1);
    expect(await onHand(f.jameson)).toBe('-45.000');
    await putCount([line(f.jameson, '100'), line(f.gin, '390')]).expect(200);
    const countId = (await submit().expect(200)).body.data.id as string;
    const socket = await connectStaffSocket();
    const availability: AvailabilityEvent[] = [];
    const low: StockLowEvent[] = [];
    socket.on('menu.availability_changed', (payload: AvailabilityEvent) => availability.push(payload));
    socket.on('stock.low', (payload: StockLowEvent) => low.push(payload));

    await confirm(countId).expect(200);

    await waitFor(() => availability.some((event) => event.menuItemId === beer.itemId), 'availability event');
    expect(availability.find((event) => event.menuItemId === beer.itemId)).toMatchObject({ isAvailable: true });
    expect(low).toEqual([expect.objectContaining({ inventoryItemId: f.gin, status: 'low' })]);
    const [jamesonOverride] = await overrideRows();
    expect(jamesonOverride).toMatchObject({ status: 'met', resolved_by_type: 'count', resolved_by_id: countId });
    expect(jamesonOverride?.cleared_at).not.toBeNull();
  });

  it('AC 13: after confirm a new PUT starts a new draft', async () => {
    const f = await fixture();
    const countId = await submittedCount(f);
    await confirm(countId).expect(200);

    const res = await putCount([line(f.jameson, '900')]).expect(200);

    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.id).not.toBe(countId);
  });

  it('AC 14: a counted item archived between submit and confirm is skipped', async () => {
    const f = await fixture();
    const countId = await submittedCount(f);
    await archive(f.gin);

    const res = await confirm(countId).expect(200);

    expect(res.body.data).toMatchObject({ applied: 1, totalDifferenceValue: '-20.00' });
    expect(await countLedger(f.jameson)).toHaveLength(1);
    expect(await countLedger(f.gin)).toEqual([]);
    expect(await onHand(f.gin)).toBe('500.000');
  });

  it('AC 15: an open after a −60 count writes off only the rest of the missing amount', async () => {
    const f = await fixture();
    await openContainer(f.jameson);
    await putRecipe(beer.variantId, [{ inventoryItemId: f.jameson, quantity: '50' }]);
    await pour('T1', beer.variantId, 12);
    expect(await onHand(f.jameson)).toBe('400.000');
    await countAndConfirmOne(f.jameson, '340');

    const open = await openContainer(f.jameson);

    expect(open.previous).toMatchObject({ used: '600.000', missing: '100.000' });
    expect(await lossRows(f.jameson)).toEqual(['-40.000']);
    expect(await onHand(f.jameson)).toBe('300.000');
  });

  it('AC 15: a count that raised stock never adds to the loss write-off', async () => {
    const f = await fixture();
    await openContainer(f.jameson);
    await putRecipe(beer.variantId, [{ inventoryItemId: f.jameson, quantity: '50' }]);
    await pour('T1', beer.variantId, 12);
    await countAndConfirmOne(f.jameson, '430');

    const open = await openContainer(f.jameson);

    expect(open.previous).toMatchObject({ missing: '100.000' });
    expect(await lossRows(f.jameson)).toEqual(['-100.000']);
  });

  it('AC 16: unmet settled at a count shows in the loss list and the item detail', async () => {
    const k = await claimFixture();
    await countAndConfirm(k);
    await dataSource.query(`UPDATE inventory_item SET average_cost = 2 WHERE id = $1`, [k.k1]);

    const list = await manager('/api/inventory/loss').expect(200);
    expect(list.body.data.items).toContainEqual({
      inventoryItemId: k.k1,
      name: 'K1',
      unit: 'ml',
      opens: 0,
      used: '0.000',
      missing: '0.000',
      explained: '0.000',
      unmetQty: '60.000',
      unaccounted: '60.000',
      unaccountedValue: '120.00',
      flagged: true,
      overThreshold: false,
      soldBeyond: false,
    });

    const detail = await manager(`/api/inventory/items/${k.k1}/loss`).expect(200);
    expect(detail.body.data.overrides).toEqual([
      {
        id: expect.any(String),
        menuItemId: beer.itemId,
        claimedQty: '300.000',
        status: 'unmet',
        unmetQty: '60.000',
        createdAt: expect.any(String),
      },
    ]);
  });

  it('AC 17: Staff gets 403 on every count route', async () => {
    const f = await fixture();
    const routes = [
      request(app.getHttpServer()).put(`${COUNTS}/current`).send({ lines: [line(f.jameson, '1')] }),
      request(app.getHttpServer()).get(`${COUNTS}/current`),
      request(app.getHttpServer()).post(`${COUNTS}/current/submit`),
      request(app.getHttpServer()).post(`${COUNTS}/${randomUUID()}/confirm`),
    ];
    for (const route of routes) {
      const res = await route.set(bearer(staffToken)).expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });

  /** AC 11 / AC 16: K1…K5 with the claims of §6 row 11, then stock moved after the claims. */
  async function claimFixture(): Promise<Record<'k1' | 'k2' | 'k3' | 'k4' | 'k5', string>> {
    const k1 = await createItem(stockItem('K1'));
    const k2 = await createItem(stockItem('K2'));
    const k3 = await createItem(stockItem('K3'));
    const k4 = await createItem(stockItem('K4'));
    const k5 = await createItem(stockItem('K5'));
    await putRecipe(beer.variantId, [{ inventoryItemId: k1, quantity: '10' }]);
    await putRecipe(singha.variantId, [{ inventoryItemId: k2, quantity: '10' }]);
    await putRecipe(leo.variantId, [{ inventoryItemId: k3, quantity: '10' }]);
    await putRecipe(negroni.variantId, [
      { inventoryItemId: k4, quantity: '10' },
      { inventoryItemId: k5, quantity: '10' },
    ]);
    await override(beer.itemId, '300');
    await override(singha.itemId, '300');
    await adjust(k3, 'out', '40');
    await override(leo.itemId, '300');
    await override(negroni.itemId);
    await adjust(k1, 'out', '90');
    await adjust(k2, 'out', '90');
    await adjust(k3, 'out', '50');
    await adjust(k4, 'in', '200');
    await adjust(k5, 'in', '200');
    return { k1, k2, k3, k4, k5 };
  }

  async function countAndConfirm(k: Record<'k1' | 'k2' | 'k3' | 'k4' | 'k5', string>): Promise<string> {
    await putCount([
      line(k.k1, '150'),
      line(k.k2, '300'),
      line(k.k3, '150'),
      line(k.k4, '140'),
      line(k.k5, '200'),
    ]).expect(200);
    const countId = (await submit().expect(200)).body.data.id as string;
    await confirm(countId).expect(200);
    return countId;
  }

  async function countAndConfirmOne(itemId: string, countedQty: string): Promise<void> {
    await putCount([line(itemId, countedQty)]).expect(200);
    const countId = (await submit().expect(200)).body.data.id as string;
    await confirm(countId).expect(200);
  }

  function line(inventoryItemId: string, countedQty: string | null): CountLine {
    return { inventoryItemId, countedQty };
  }

  function bearer(token: string): Record<string, string> {
    return { Authorization: `Bearer ${token}` };
  }

  function putCount(lines: CountLine[]): request.Test {
    return request(app.getHttpServer()).put(`${COUNTS}/current`).set(bearer(managerToken)).send({ lines });
  }

  function getCurrent(): request.Test {
    return manager(`${COUNTS}/current`);
  }

  function submit(): request.Test {
    return request(app.getHttpServer()).post(`${COUNTS}/current/submit`).set(bearer(managerToken));
  }

  function confirm(countId: string): request.Test {
    return request(app.getHttpServer()).post(`${COUNTS}/${countId}/confirm`).set(bearer(managerToken));
  }

  function manager(path: string): request.Test {
    return request(app.getHttpServer()).get(path).set(bearer(managerToken));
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

  async function archive(itemId: string): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/archive`)
      .set(bearer(managerToken))
      .expect(200);
  }

  async function putRecipe(variantId: string, lines: Array<{ inventoryItemId: string; quantity: string }>): Promise<void> {
    await request(app.getHttpServer())
      .put(`/api/menu/variants/${variantId}/ingredients`)
      .set(bearer(managerToken))
      .send({ lines })
      .expect(200);
  }

  async function adjust(itemId: string, direction: 'in' | 'out', qty: string): Promise<void> {
    await request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/adjustments`)
      .set(bearer(managerToken))
      .send({ direction, qty, reason: 'spill', clientKey: randomUUID() })
      .expect(201);
  }

  async function override(menuItemId: string, claimedQty?: string): Promise<void> {
    const body: Body = claimedQty === undefined ? { menuItemId } : { menuItemId, claimedQty };
    await request(app.getHttpServer())
      .post('/api/inventory/overrides')
      .set(bearer(staffToken))
      .send(body)
      .expect(200);
  }

  async function openContainer(itemId: string): Promise<{ previous: Body | null }> {
    const res = await request(app.getHttpServer())
      .post(`/api/inventory/items/${itemId}/open`)
      .set(bearer(staffToken))
      .send({ clientKey: randomUUID() })
      .expect(200);
    return res.body.data as { previous: Body | null };
  }

  async function openSeatVisit(label: string): Promise<string> {
    const seat = await seatByLabel(dataSource, label);
    const res = await openVisit(app, staffToken, seat.id).expect(201);
    return res.body.data.visit.id as string;
  }

  function placeOrder(visitId: string, variantId: string): request.Test {
    return request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken))
      .send({ items: [{ variantId, quantity: 1 }] });
  }

  async function pour(label: string, variantId: string, count: number): Promise<void> {
    const visitId = await openSeatVisit(label);
    for (let index = 0; index < count; index += 1) {
      await placeOrder(visitId, variantId).expect(201);
    }
  }

  async function onHand(itemId: string): Promise<string> {
    const rows: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand::text FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    return rows[0]?.quantity_on_hand ?? '';
  }

  async function countRows(): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(`SELECT count(*)::text AS count FROM stock_count`);
    return Number(rows[0]?.count);
  }

  async function countLedger(itemId: string): Promise<CountRow[]> {
    return await dataSource.query(
      `SELECT tx_type, delta_quantity::text, reason, unit_cost_snapshot::text, reference_type, reference_id, created_by
       FROM inventory_transaction WHERE inventory_item_id = $1 AND tx_type = 'count' ORDER BY created_at, id`,
      [itemId],
    );
  }

  async function countLedgerTotal(countId: string): Promise<number> {
    const rows: Array<{ count: string }> = await dataSource.query(
      `SELECT count(*)::text AS count FROM inventory_transaction
       WHERE tx_type = 'count' AND reference_type = 'stock_count' AND reference_id = $1`,
      [countId],
    );
    return Number(rows[0]?.count);
  }

  async function lossRows(itemId: string): Promise<string[]> {
    const rows: Array<{ delta_quantity: string }> = await dataSource.query(
      `SELECT delta_quantity::text FROM inventory_transaction
       WHERE inventory_item_id = $1 AND tx_type = 'loss' ORDER BY created_at, id`,
      [itemId],
    );
    return rows.map((row) => row.delta_quantity);
  }

  async function overrideRows(): Promise<OverrideRow[]> {
    return await dataSource.query(
      `SELECT s.inventory_item_id, s.status, s.unmet_qty::text, s.resolved_by_type, s.resolved_by_id, s.cleared_at
       FROM stock_override s JOIN inventory_item i ON i.id = s.inventory_item_id
       ORDER BY i.name ASC`,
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
