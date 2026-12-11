import './set-auth-env.js';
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
import { asGuest, seatByLabel, startGuest, variantByName } from './customer-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const IDEMPOTENCY_KEY = '5d2f0c3a-8b1e-4f6a-9c7d-2e4b6a8c0f17';

type Body = Record<string, unknown>;
type Line = { variantId: string; quantity: number };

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

interface LedgerRow {
  inventory_item_id: string;
  tx_type: string;
  delta_quantity: string;
  unit_cost_snapshot: string | null;
  reference_type: string;
  reference_id: string;
  reason: string | null;
  notes: string | null;
  created_by: string | null;
}

describe('Stock deduction on order, give-back on void (e2e, BRIEF-087 AC 4-17)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let managerId: string;
  let staffId: string;
  let managerToken: string;
  let staffToken: string;
  let jamesonId: string;
  let limeId: string;
  let syrupId: string;
  let variantV: string;
  let variantN: string;
  let beerItemId: string;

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
    managerId = await insertStaff(dataSource, 'Manager M', 'ผู้จัดการ');
    staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    managerToken = (await staffSession(app, managerId)).accessToken;
    staffToken = (await staffSession(app, staffId)).accessToken;
    await seedVenue(dataSource);
    await seedMenu(dataSource);

    jamesonId = await createItem(JAMESON);
    limeId = await createItem(LIME);
    syrupId = await createItem(SYRUP);
    const beer = await variantByName(dataSource, 'ช้างดราฟต์');
    variantV = beer.variantId;
    beerItemId = beer.itemId;
    variantN = (await variantByName(dataSource, 'ถั่วทอดสมุนไพร')).variantId;

    await putRecipe(variantV, [
      { inventoryItemId: jamesonId, quantity: '45' },
      { inventoryItemId: limeId, quantity: '1' },
    ]);
    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used) VALUES ($1, $2, 10)`,
      [variantV, syrupId],
    );
    await request(app.getHttpServer()).post(`/api/inventory/items/${syrupId}/archive`).set(bearer(managerToken)).expect(200);
  });

  it('AC 4: a staff order takes stock in one usage row per tracked active item', async () => {
    const order = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    const lineId = firstLineId(order);

    expect(await onHand(jamesonId)).toBe('2010.000');
    expect(await onHand(syrupId)).toBe('500.000');
    expect(await orderRows()).toEqual([
      {
        id: expect.any(String),
        inventory_item_id: jamesonId,
        tx_type: 'usage',
        delta_quantity: '-90.000',
        unit_cost_snapshot: '1.1143',
        reference_type: 'order_item',
        reference_id: lineId,
        reason: null,
        notes: null,
        created_by: staffId,
      },
    ]);
  });

  it('AC 5: a guest QR order takes the same stock with no actor', async () => {
    const guest = await startGuest(app, (await seatByLabel(dataSource, 'T1')).qr);
    const sent = await asGuest(app, 'post', '/orders', guest).send({ items: [{ variantId: variantV, quantity: 2 }] });
    expect(sent.status).toBe(201);
    const lines: Array<{ id: string }> = await dataSource.query(
      `SELECT i.id FROM order_item i JOIN order_ticket t ON t.id = i.ticket_id WHERE t.order_id = $1`,
      [sent.body.data.orderId],
    );

    expect(await onHand(jamesonId)).toBe('2010.000');
    const rows = await orderRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      inventory_item_id: jamesonId,
      tx_type: 'usage',
      delta_quantity: '-90.000',
      unit_cost_snapshot: '1.1143',
      reference_id: lines[0]?.id,
      created_by: null,
    });
  });

  it('AC 6: a variant with no recipe writes no order row', async () => {
    await placeOrder(await openSeat('T1'), [{ variantId: variantN, quantity: 1 }]);
    expect(await orderRows()).toEqual([]);
  });

  it('AC 7: stock may go negative', async () => {
    const lowId = await createItem({ ...JAMESON, name: 'Jameson Low', openingQty: '30', openingUnitCost: '1.0000' });
    await putRecipe(variantN, [{ inventoryItemId: lowId, quantity: '45' }]);
    await placeOrder(await openSeat('T1'), [{ variantId: variantN, quantity: 1 }]);
    expect(await onHand(lowId)).toBe('-15.000');
  });

  it('AC 8: a failing deduction rolls the whole order back', async () => {
    await putRecipe(variantN, [{ inventoryItemId: jamesonId, quantity: '600000000' }]);
    const visitId = await openSeat('T1');
    const stateBefore = await visitState(visitId);
    const countsBefore = await orderCounts();

    const response = await request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken))
      .send({ items: [{ variantId: variantN, quantity: 2 }] });

    expect(response.status).toBe(500);
    expect(response.body.code).toBe('INTERNAL_ERROR');
    expect(await orderCounts()).toEqual(countsBefore);
    expect(await orderRows()).toEqual([]);
    expect(await onHand(jamesonId)).toBe('2100.000');
    expect(await visitState(visitId)).toBe(stateBefore);
  });

  it('AC 9: a void and a new order on the same item at once lose no update', async () => {
    const first = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    const otherVisit = await openSeat('T2');

    const [voided, placed] = await Promise.all([
      voidLine(firstLineId(first)),
      request(app.getHttpServer())
        .post(`/api/visits/${otherVisit}/orders`)
        .set(bearer(staffToken))
        .send({ items: [{ variantId: variantV, quantity: 1 }] }),
    ]);

    expect(voided.status).toBe(200);
    expect(placed.status).toBe(201);
    expect(await onHand(jamesonId)).toBe('2055.000');
    expect(pairs(await orderRows())).toEqual(sortedPairs(['usage', '-90.000'], ['cancel', '90.000'], ['usage', '-45.000']));
  });

  it('AC 10: a void on a pending ticket gives the stock back', async () => {
    const order = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    const lineId = firstLineId(order);
    const before = await orderRows();

    await voidLine(lineId).expect(200);

    const added = newRows(before, await orderRows());
    expect(added).toEqual([
      expect.objectContaining({
        inventory_item_id: jamesonId,
        tx_type: 'cancel',
        delta_quantity: '90.000',
        unit_cost_snapshot: '1.1143',
        reference_type: 'order_item',
        reference_id: lineId,
        reason: null,
        notes: null,
      }),
    ]);
    expect(await onHand(jamesonId)).toBe('2100.000');
  });

  it.each(['accepted', 'sent', 'issue'] as const)(
    'AC 11: a void after the ticket left pending (%s) records waste and keeps stock taken',
    async (status) => {
      const order = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
      const ticketId = order.tickets[0]!.id;
      if (status === 'issue') {
        await ticketAction(ticketId, 'flag-issue', { reason: 'equipment' }).expect(200);
      } else {
        await ticketAction(ticketId, 'accept').expect(200);
      }
      if (status === 'sent') await ticketAction(ticketId, 'send').expect(200);
      const before = await orderRows();

      await voidLine(firstLineId(order)).expect(200);

      const added = newRows(before, await orderRows());
      expect(pairs(added)).toEqual(sortedPairs(['usage', '90.000'], ['waste', '-90.000']));
      for (const row of added) {
        expect(row).toMatchObject({ unit_cost_snapshot: '1.1143', reference_id: firstLineId(order), reason: null });
      }
      expect(await onHand(jamesonId)).toBe('2010.000');
    },
  );

  it('AC 12: a comp takes nothing back, and a void after comp is refused', async () => {
    const order = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    const lineId = firstLineId(order);
    const before = await orderRows();

    await request(app.getHttpServer())
      .post(`/api/order-items/${lineId}/comp`)
      .set(bearer(managerToken))
      .send({ reason: 'special_service' })
      .expect(200);
    expect(newRows(before, await orderRows())).toEqual([]);

    const voided = await voidLine(lineId);
    expect(voided.status).toBe(409);
    expect(voided.body.code).toBe('INVALID_STATE_TRANSITION');
    expect(newRows(before, await orderRows())).toEqual([]);
    expect(await onHand(jamesonId)).toBe('2010.000');
  });

  it('AC 13: an 86 auto-voids pending lines on two tables and gives the stock back with no actor', async () => {
    await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    await placeOrder(await openSeat('T2'), [{ variantId: variantV, quantity: 2 }]);
    const before = await orderRows();

    await request(app.getHttpServer())
      .post(`/api/menu/items/${beerItemId}/mark-unavailable`)
      .set(bearer(managerToken))
      .expect(200);

    const added = newRows(before, await orderRows());
    expect(pairs(added)).toEqual(sortedPairs(['cancel', '90.000'], ['cancel', '90.000']));
    for (const row of added) expect(row.created_by).toBeNull();
    expect(await onHand(jamesonId)).toBe('2100.000');
    const items: Array<{ updated_by: string | null }> = await dataSource.query(
      `SELECT updated_by FROM inventory_item WHERE id = $1`,
      [jamesonId],
    );
    expect(items[0]?.updated_by).not.toBe(managerId);
  });

  it('AC 14: the give-back uses what the order took, not the changed recipe', async () => {
    const order = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    await putRecipe(variantV, [{ inventoryItemId: jamesonId, quantity: '60' }]);
    const before = await orderRows();

    await voidLine(firstLineId(order)).expect(200);

    expect(pairs(newRows(before, await orderRows()))).toEqual([['cancel', '90.000']]);
    expect(await onHand(jamesonId)).toBe('2100.000');
  });

  it('AC 15: voiding a line that took no stock writes nothing', async () => {
    const order = await placeOrder(await openSeat('T1'), [{ variantId: variantN, quantity: 1 }]);
    await voidLine(firstLineId(order)).expect(200);
    expect(await orderRows()).toEqual([]);
  });

  it('AC 16: two voids of the same line at once give back once', async () => {
    const order = await placeOrder(await openSeat('T1'), [{ variantId: variantV, quantity: 2 }]);
    const lineId = firstLineId(order);

    const results = await Promise.all([voidLine(lineId), voidLine(lineId)]);

    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(results.find((result) => result.status === 409)?.body.code).toBe('INVALID_STATE_TRANSITION');
    expect((await orderRows()).filter((row) => row.tx_type === 'cancel')).toHaveLength(1);
    expect(await onHand(jamesonId)).toBe('2100.000');
  });

  it('AC 17: an idempotent replay takes stock once', async () => {
    const visitId = await openSeat('T1');
    const send = () =>
      request(app.getHttpServer())
        .post(`/api/visits/${visitId}/orders`)
        .set({ ...bearer(staffToken), 'Idempotency-Key': IDEMPOTENCY_KEY })
        .send({ items: [{ variantId: variantV, quantity: 2 }] });

    const first = await send();
    const second = await send();

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect((await orderRows()).filter((row) => row.tx_type === 'usage')).toHaveLength(1);
    expect(await onHand(jamesonId)).toBe('2010.000');
  });

  function bearer(token: string): { Authorization: string } {
    return { Authorization: `Bearer ${token}` };
  }

  async function createItem(body: Body): Promise<string> {
    const response = await request(app.getHttpServer()).post('/api/inventory/items').set(bearer(managerToken)).send(body);
    expect(response.status).toBe(201);
    return response.body.data.id as string;
  }

  async function putRecipe(variantId: string, lines: Array<{ inventoryItemId: string; quantity: string }>): Promise<void> {
    await request(app.getHttpServer())
      .put(`/api/menu/variants/${variantId}/ingredients`)
      .set(bearer(managerToken))
      .send({ lines })
      .expect(200);
  }

  async function openSeat(label: string): Promise<string> {
    const seat = await seatByLabel(dataSource, label);
    const response = await request(app.getHttpServer())
      .post('/api/visits')
      .set(bearer(staffToken))
      .send({ tableSeatId: seat.id })
      .expect(201);
    return response.body.data.visit.id as string;
  }

  async function placeOrder(visitId: string, items: Line[]): Promise<Order> {
    const response = await request(app.getHttpServer())
      .post(`/api/visits/${visitId}/orders`)
      .set(bearer(staffToken))
      .send({ items })
      .expect(201);
    return response.body.data as Order;
  }

  function firstLineId(order: Order): string {
    return order.tickets[0]!.items[0]!.id;
  }

  function voidLine(lineId: string) {
    return request(app.getHttpServer())
      .post(`/api/order-items/${lineId}/void`)
      .set(bearer(managerToken))
      .send({ reason: 'spoiled' });
  }

  function ticketAction(ticketId: string, action: string, body: Body = {}) {
    return request(app.getHttpServer()).post(`/api/tickets/${ticketId}/${action}`).set(bearer(managerToken)).send(body);
  }

  async function onHand(itemId: string): Promise<string> {
    const rows: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [itemId],
    );
    return rows[0]!.quantity_on_hand;
  }

  async function orderRows(): Promise<Array<LedgerRow & { id: string }>> {
    return await dataSource.query(
      `SELECT id, inventory_item_id, tx_type, delta_quantity, unit_cost_snapshot, reference_type, reference_id,
              reason, notes, created_by
       FROM inventory_transaction WHERE reference_type = 'order_item' ORDER BY id`,
    );
  }

  function newRows(
    before: Array<LedgerRow & { id: string }>,
    after: Array<LedgerRow & { id: string }>,
  ): Array<LedgerRow & { id: string }> {
    const seen = new Set(before.map((row) => row.id));
    return after.filter((row) => !seen.has(row.id));
  }

  function pairs(rows: LedgerRow[]): string[][] {
    return sortedPairs(...rows.map((row) => [row.tx_type, row.delta_quantity]));
  }

  function sortedPairs(...items: string[][]): string[][] {
    return items.map((item) => [...item]).sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : 1));
  }

  async function orderCounts(): Promise<Record<string, number>> {
    const rows: Array<{ orders: string; tickets: string; items: string }> = await dataSource.query(
      `SELECT (SELECT COUNT(*) FROM order_record)::text AS orders,
              (SELECT COUNT(*) FROM order_ticket)::text AS tickets,
              (SELECT COUNT(*) FROM order_item)::text AS items`,
    );
    const row = rows[0]!;
    return { orders: Number(row.orders), tickets: Number(row.tickets), items: Number(row.items) };
  }

  async function visitState(visitId: string): Promise<string> {
    const rows: Array<{ state: string }> = await dataSource.query(`SELECT state FROM visit WHERE id = $1`, [visitId]);
    return rows[0]!.state;
  }
});
