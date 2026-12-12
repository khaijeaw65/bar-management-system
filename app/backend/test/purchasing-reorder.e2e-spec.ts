import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';

interface ReorderItemResponse {
  inventoryItemId: string;
  name: string;
  category: 'A' | 'B' | 'C';
  unit: 'ml' | 'piece' | 'portion';
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  quantityOnHand: string;
  lowStockThreshold: string | null;
  averageCost: string | null;
  defaultSupplierId: string | null;
  reason: 'threshold' | 'request';
  request: {
    requestedAt: string;
    requestedByName: string | null;
    note: string | null;
  } | null;
  suggestedQty: string;
}

interface PurchaseOrderLineResponse {
  id: string;
  inventoryItemId: string;
  itemName: string;
  qtyPurchaseUnits: string;
  expectedUnitCost: string | null;
  lineTotal: string | null;
}

interface PurchaseOrderResponse {
  id: string;
  poNo: string;
  supplierId: string;
  supplierName: string;
  status: string;
  lines: PurchaseOrderLineResponse[];
  expectedTotal: string;
}

interface ReorderPosResultResponse {
  orders: PurchaseOrderResponse[];
  unassigned: string[];
  alreadyOrdered: string[];
}

interface EightItemFixture {
  charoenpholId: string;
  changthongId: string;
  jimBeamId: string;
  kegId: string;
  sodaId: string;
  tonicId: string;
  oldId: string;
}

describe('Purchasing reorder API (e2e, BRIEF-113 AC 1-6)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
  let accessToken: string;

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
    ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);
  });

  it('AC 1-3: lists reorder items, creates grouped draft POs idempotently, and validates Idempotency-Key', async () => {
    const fx = await seedEightItems();

    // AC 1: GET /api/purchasing/reorder
    const listRes = await request(app.getHttpServer()).get('/api/purchasing/reorder').set(auth());
    expect(listRes.status).toBe(200);
    const items = listRes.body.data.items as ReorderItemResponse[];
    expect(items.map((item) => item.name)).toEqual(['Jim Beam', 'Keg', 'Soda', 'Tonic']);

    expect(items[0]).toMatchObject({
      inventoryItemId: fx.jimBeamId,
      name: 'Jim Beam',
      category: 'A',
      unit: 'ml',
      containerName: 'ขวด',
      containerSize: '700.000',
      purchaseUnit: 'ลัง',
      unitsPerPurchase: '8400.000',
      quantityOnHand: '800.000',
      lowStockThreshold: '1400.000',
      averageCost: '1.0000',
      defaultSupplierId: fx.charoenpholId,
      reason: 'threshold',
      request: null,
      suggestedQty: '1.000',
    });

    expect(items[1]).toMatchObject({
      inventoryItemId: fx.kegId,
      name: 'Keg',
      category: 'A',
      unit: 'ml',
      containerName: 'ถัง',
      containerSize: '30000.000',
      purchaseUnit: null,
      unitsPerPurchase: null,
      quantityOnHand: '0.000',
      lowStockThreshold: '30000.000',
      averageCost: null,
      defaultSupplierId: fx.changthongId,
      reason: 'threshold',
      request: null,
      suggestedQty: '2.000',
    });

    expect(items[2]).toMatchObject({
      inventoryItemId: fx.sodaId,
      name: 'Soda',
      category: 'C',
      unit: 'piece',
      containerName: null,
      containerSize: null,
      purchaseUnit: null,
      unitsPerPurchase: null,
      quantityOnHand: '0.000',
      lowStockThreshold: null,
      averageCost: null,
      defaultSupplierId: null,
      reason: 'request',
      suggestedQty: '1.000',
    });
    expect(items[2]?.request).toMatchObject({
      requestedByName: 'Beam',
      note: 'เหลือลังเดียว',
    });
    expect(typeof items[2]?.request?.requestedAt).toBe('string');

    expect(items[3]).toMatchObject({
      inventoryItemId: fx.tonicId,
      name: 'Tonic',
      category: 'A',
      unit: 'piece',
      containerName: null,
      containerSize: null,
      purchaseUnit: null,
      unitsPerPurchase: null,
      quantityOnHand: '0.000',
      lowStockThreshold: null,
      averageCost: null,
      defaultSupplierId: fx.changthongId,
      reason: 'threshold',
      request: null,
      suggestedQty: '1.000',
    });

    // AC 2: POST /api/purchasing/reorder/po
    const key1 = randomUUID();
    const body1 = {
      lines: [
        { inventoryItemId: fx.jimBeamId, qtyPurchaseUnits: '1', expectedUnitCost: '8400.00' },
        { inventoryItemId: fx.kegId, qtyPurchaseUnits: '2', expectedUnitCost: null },
        { inventoryItemId: fx.sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null },
      ],
    };
    const createRes = await request(app.getHttpServer())
      .post('/api/purchasing/reorder/po')
      .set(auth())
      .set('Idempotency-Key', key1)
      .send(body1);
    expect(createRes.status).toBe(201);
    const created = createRes.body.data as ReorderPosResultResponse;
    expect(created.unassigned).toEqual([fx.sodaId]);
    expect(created.alreadyOrdered).toEqual([]);
    expect(created.orders).toHaveLength(2);
    expect(created.orders.map((po) => po.supplierName)).toEqual(['เจริญผล ลิคเคอร์', 'ช้างทอง ดิสทริบิวชั่น']);
    expect(created.orders[0]).toMatchObject({
      supplierId: fx.charoenpholId,
      status: 'draft',
      expectedTotal: '8400.00',
    });
    expect(created.orders[0]?.lines).toHaveLength(1);
    expect(created.orders[0]?.lines[0]).toMatchObject({
      inventoryItemId: fx.jimBeamId,
      qtyPurchaseUnits: '1.000',
      expectedUnitCost: '8400.00',
    });
    expect(created.orders[1]).toMatchObject({
      supplierId: fx.changthongId,
      status: 'draft',
      expectedTotal: '0.00',
    });
    expect(created.orders[1]?.lines).toHaveLength(1);
    expect(created.orders[1]?.lines[0]).toMatchObject({
      inventoryItemId: fx.kegId,
      qtyPurchaseUnits: '2.000',
      expectedUnitCost: null,
    });

    const ordersRes = await request(app.getHttpServer()).get('/api/purchasing/orders').set(auth());
    expect(ordersRes.status).toBe(200);
    const poIds = (ordersRes.body.data.items as PurchaseOrderResponse[]).map((po) => po.id);
    expect(poIds).toContain(created.orders[0]?.id);
    expect(poIds).toContain(created.orders[1]?.id);

    const afterListRes = await request(app.getHttpServer()).get('/api/purchasing/reorder').set(auth());
    expect(afterListRes.status).toBe(200);
    expect((afterListRes.body.data.items as ReorderItemResponse[]).map((item) => item.name)).toEqual([
      'Soda',
      'Tonic',
    ]);

    // AC 3: idempotency replay, key reuse mismatch, missing/empty/invalid header
    const poCountBefore = await countPurchaseOrders();
    const replayRes = await request(app.getHttpServer())
      .post('/api/purchasing/reorder/po')
      .set(auth())
      .set('Idempotency-Key', key1)
      .send(body1);
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data).toEqual(created);
    expect(await countPurchaseOrders()).toBe(poCountBefore);

    const reusedRes = await request(app.getHttpServer())
      .post('/api/purchasing/reorder/po')
      .set(auth())
      .set('Idempotency-Key', key1)
      .send({
        lines: [
          { inventoryItemId: fx.jimBeamId, qtyPurchaseUnits: '1', expectedUnitCost: '8400.00' },
          { inventoryItemId: fx.kegId, qtyPurchaseUnits: '3', expectedUnitCost: null },
          { inventoryItemId: fx.sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null },
        ],
      });
    expect(reusedRes.status).toBe(409);
    expect(reusedRes.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const missingHeaderRes = await request(app.getHttpServer())
      .post('/api/purchasing/reorder/po')
      .set(auth())
      .send(body1);
    expect(missingHeaderRes.status).toBe(400);
    expect(missingHeaderRes.body.code).toBe('VALIDATION_ERROR');

    const emptyHeaderRes = await request(app.getHttpServer())
      .post('/api/purchasing/reorder/po')
      .set(auth())
      .set('Idempotency-Key', '')
      .send(body1);
    expect(emptyHeaderRes.status).toBe(400);
    expect(emptyHeaderRes.body.code).toBe('VALIDATION_ERROR');

    const badHeaderRes = await request(app.getHttpServer())
      .post('/api/purchasing/reorder/po')
      .set(auth())
      .set('Idempotency-Key', 'not-a-uuid')
      .send(body1);
    expect(badHeaderRes.status).toBe(400);
    expect(badHeaderRes.body.code).toBe('VALIDATION_ERROR');
  });

  it('AC 4: serialises overlapping POSTs with different keys via the advisory lock so only one PO is created', async () => {
    const charoenpholId = await createSupplier('เจริญผล ลิคเคอร์');
    const [jimBeam]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item
         (name, category, unit, container_name, container_size, quantity_on_hand, low_stock_threshold, auto_86_enabled, default_supplier_id, purchase_unit, units_per_purchase, average_cost)
       VALUES
         ('Jim Beam', 'A', 'ml', 'ขวด', 700, 800, 1400, true, $1, 'ลัง', 8400, 1.0000)
       RETURNING id`,
      [charoenpholId],
    );
    assert(jimBeam, 'Jim Beam inserted');

    const payload = {
      lines: [{ inventoryItemId: jimBeam.id, qtyPurchaseUnits: '1', expectedUnitCost: '8400.00' }],
    };

    const holder = dataSource.createQueryRunner();
    await holder.connect();
    await holder.startTransaction();
    try {
      await holder.query(`SELECT pg_advisory_xact_lock(hashtextextended('purchasing:reorder-po', 0))`);

      let settled = 0;
      const reqA = request(app.getHttpServer())
        .post('/api/purchasing/reorder/po')
        .set(auth())
        .set('Idempotency-Key', randomUUID())
        .send(payload)
        .then((res) => {
          settled += 1;
          return res;
        });
      const reqB = request(app.getHttpServer())
        .post('/api/purchasing/reorder/po')
        .set(auth())
        .set('Idempotency-Key', randomUUID())
        .send(payload)
        .then((res) => {
          settled += 1;
          return res;
        });

      const deadline = Date.now() + 5000;
      while (Date.now() < deadline && settled === 0) {
        const [waiters]: Array<{ n: string }> = await dataSource.query(
          `SELECT COUNT(*) AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`,
        );
        if (Number(waiters?.n ?? 0) >= 2) break;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      await holder.commitTransaction();

      const [resA, resB] = await Promise.all([reqA, reqB]);
      expect(resA.status).toBe(201);
      expect(resB.status).toBe(201);

      const results = [resA.body.data as ReorderPosResultResponse, resB.body.data as ReorderPosResultResponse];
      const winners = results.filter((result) => result.orders.length === 1);
      const losers = results.filter((result) => result.orders.length === 0);
      expect(winners).toHaveLength(1);
      expect(losers).toHaveLength(1);
      expect(winners[0]?.alreadyOrdered).toEqual([]);
      expect(winners[0]?.orders[0]?.lines[0]?.inventoryItemId).toBe(jimBeam.id);
      expect(losers[0]?.alreadyOrdered).toEqual([jimBeam.id]);
      expect(await countPurchaseOrders()).toBe(1);
    } finally {
      if (holder.isTransactionActive) await holder.rollbackTransaction();
      await holder.release();
    }
  });

  it('AC 5: sets default supplier on an item and rejects archived supplier, archived item, and unknown item', async () => {
    const fx = await seedEightItems();
    const archivedSupplierId = await createSupplier('ผู้ขายปิดใช้งาน');
    const archiveRes = await request(app.getHttpServer())
      .post(`/api/purchasing/suppliers/${archivedSupplierId}/archive`)
      .set(auth());
    expect(archiveRes.status).toBe(200);

    const setRes = await request(app.getHttpServer())
      .put(`/api/purchasing/reorder/items/${fx.sodaId}/supplier`)
      .set(auth())
      .send({ supplierId: fx.charoenpholId });
    expect(setRes.status).toBe(200);
    expect(setRes.body.data).toEqual({
      inventoryItemId: fx.sodaId,
      defaultSupplierId: fx.charoenpholId,
    });

    const listRes = await request(app.getHttpServer()).get('/api/purchasing/reorder').set(auth());
    expect(listRes.status).toBe(200);
    const soda = (listRes.body.data.items as ReorderItemResponse[]).find((item) => item.inventoryItemId === fx.sodaId);
    expect(soda?.defaultSupplierId).toBe(fx.charoenpholId);

    const archivedSupplierRes = await request(app.getHttpServer())
      .put(`/api/purchasing/reorder/items/${fx.sodaId}/supplier`)
      .set(auth())
      .send({ supplierId: archivedSupplierId });
    expect(archivedSupplierRes.status).toBe(400);
    expect(archivedSupplierRes.body.code).toBe('VALIDATION_ERROR');
    expect(archivedSupplierRes.body.message).toBe('ผู้ขายไม่พบหรือปิดใช้งานแล้ว');

    const archivedItemRes = await request(app.getHttpServer())
      .put(`/api/purchasing/reorder/items/${fx.oldId}/supplier`)
      .set(auth())
      .send({ supplierId: fx.charoenpholId });
    expect(archivedItemRes.status).toBe(400);
    expect(archivedItemRes.body.code).toBe('VALIDATION_ERROR');
    expect(archivedItemRes.body.message).toBe('สินค้าไม่พบหรือปิดใช้งานแล้ว');

    const unknownItemRes = await request(app.getHttpServer())
      .put(`/api/purchasing/reorder/items/${UNKNOWN}/supplier`)
      .set(auth())
      .send({ supplierId: fx.charoenpholId });
    expect(unknownItemRes.status).toBe(400);
    expect(unknownItemRes.body.code).toBe('VALIDATION_ERROR');
    expect(unknownItemRes.body.message).toBe('สินค้าไม่พบหรือปิดใช้งานแล้ว');
  });

  it('AC 6: forbids Staff without purchasing:manage on all three reorder routes', async () => {
    const fx = await seedEightItems();
    const staffId = await insertStaff(dataSource, 'Staff', 'พนักงาน');
    const staffAuth = { Authorization: `Bearer ${(await staffSession(app, staffId)).accessToken}` };

    const responses = await Promise.all([
      request(app.getHttpServer()).get('/api/purchasing/reorder').set(staffAuth),
      request(app.getHttpServer())
        .post('/api/purchasing/reorder/po')
        .set(staffAuth)
        .set('Idempotency-Key', randomUUID())
        .send({ lines: [{ inventoryItemId: fx.jimBeamId, qtyPurchaseUnits: '1', expectedUnitCost: null }] }),
      request(app.getHttpServer())
        .put(`/api/purchasing/reorder/items/${fx.sodaId}/supplier`)
        .set(staffAuth)
        .send({ supplierId: fx.charoenpholId }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  async function createSupplier(name: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/purchasing/suppliers')
      .set(auth())
      .send({ name, contactName: null, phone: null, lineId: null, creditDays: 30, note: null });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  async function countPurchaseOrders(): Promise<number> {
    const [row]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM purchase_order`);
    return Number(row?.n ?? 0);
  }

  async function seedEightItems(): Promise<EightItemFixture> {
    const charoenpholId = await createSupplier('เจริญผล ลิคเคอร์');
    const changthongId = await createSupplier('ช้างทอง ดิสทริบิวชั่น');

    const rows: Array<{ id: string; name: string }> = await dataSource.query(
      `INSERT INTO inventory_item
         (name, category, unit, container_name, container_size, quantity_on_hand, low_stock_threshold, auto_86_enabled, default_supplier_id, purchase_unit, units_per_purchase, average_cost, is_active)
       VALUES
         ('Jim Beam', 'A', 'ml', 'ขวด', 700, 800, 1400, true, $1, 'ลัง', 8400, 1.0000, true),
         ('Keg', 'A', 'ml', 'ถัง', 30000, 0, 30000, true, $2, NULL, NULL, NULL, true),
         ('Soda', 'C', 'piece', NULL, NULL, 0, NULL, false, NULL, NULL, NULL, NULL, true),
         ('Tonic', 'A', 'piece', NULL, NULL, 0, NULL, true, $2, NULL, NULL, NULL, true),
         ('Lime', 'B', 'piece', NULL, NULL, 5000, 1000, false, NULL, NULL, NULL, NULL, true),
         ('Rum', 'A', 'ml', 'ขวด', 700, 0, 700, true, $1, 'ลัง', 8400, NULL, true),
         ('Gin', 'A', 'ml', 'ขวด', 700, 0, 700, true, $1, 'ลัง', 8400, NULL, true),
         ('Old', 'A', 'ml', 'ขวด', 700, 0, 700, true, NULL, NULL, NULL, NULL, false)
       RETURNING id, name`,
      [charoenpholId, changthongId],
    );
    const byName = new Map(rows.map((row) => [row.name, row.id]));
    const jimBeamId = byName.get('Jim Beam');
    const kegId = byName.get('Keg');
    const sodaId = byName.get('Soda');
    const tonicId = byName.get('Tonic');
    const rumId = byName.get('Rum');
    const ginId = byName.get('Gin');
    const oldId = byName.get('Old');
    assert(jimBeamId && kegId && sodaId && tonicId && rumId && ginId && oldId, 'eight fixture items inserted');

    await dataSource.query(
      `INSERT INTO restock_request (inventory_item_id, notes, status, created_by, created_at)
       VALUES
         ($1, 'ขอสั่งเพิ่ม', 'acknowledged', $2, NOW() - INTERVAL '1 hour'),
         ($1, 'เหลือลังเดียว', 'pending', $2, NOW())`,
      [sodaId, ownerId],
    );

    const draftPoRes = await request(app.getHttpServer())
      .post('/api/purchasing/orders')
      .set(auth())
      .send({
        supplierId: charoenpholId,
        note: null,
        lines: [{ inventoryItemId: rumId, qtyPurchaseUnits: '1', expectedUnitCost: null }],
      });
    expect(draftPoRes.status).toBe(201);

    const sentPoRes = await request(app.getHttpServer())
      .post('/api/purchasing/orders')
      .set(auth())
      .send({
        supplierId: charoenpholId,
        note: null,
        lines: [{ inventoryItemId: ginId, qtyPurchaseUnits: '1', expectedUnitCost: null }],
      });
    expect(sentPoRes.status).toBe(201);
    const sendRes = await request(app.getHttpServer())
      .post(`/api/purchasing/orders/${sentPoRes.body.data.id as string}/send`)
      .set(auth());
    expect(sendRes.status).toBe(200);

    return { charoenpholId, changthongId, jimBeamId, kegId, sodaId, tonicId, oldId };
  }
});
