import './set-auth-env.js';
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

interface PurchaseOrderLineResponse {
  id: string;
  inventoryItemId: string;
  itemName: string;
  unit: string;
  containerName: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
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
  sentAt: string | null;
  note: string | null;
  lines: PurchaseOrderLineResponse[];
  expectedTotal: string;
  createdAt: string;
  updatedAt: string;
}

interface PurchaseOrderListResponse {
  items: PurchaseOrderResponse[];
  nextCursor: string | null;
  counts: {
    all: number;
    draft: number;
    sent: number;
    received: number;
    closed_short: number;
    cancelled: number;
  };
}

describe('Purchasing orders API (e2e, BRIEF-091 AC 6-14)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;
  let jimBeamId: string;
  let sodaId: string;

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
    await resetState();
    await app.close();
  });

  beforeEach(async () => {
    await resetState();
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Beam');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);

    const items: Array<{ id: string; name: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, container_name, container_size, auto_86_enabled, purchase_unit, units_per_purchase)
       VALUES
         ('Jim Beam', 'A', 'ml', 'ขวด', 700, true, 'ลัง', 8400),
         ('Soda', 'C', 'piece', NULL, NULL, false, NULL, NULL)
       RETURNING id, name`,
    );
    const jimBeam = items.find((i) => i.name === 'Jim Beam');
    const soda = items.find((i) => i.name === 'Soda');
    assert(jimBeam && soda, 'fixture inventory items inserted');
    jimBeamId = jimBeam.id;
    sodaId = soda.id;
  });

  it('AC 6: creates a draft PO with sequential poNo, lines in request order, computed lineTotal and expectedTotal', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const payload = {
      supplierId,
      note: null,
      lines: [
        { inventoryItemId: sodaId, qtyPurchaseUnits: '24', expectedUnitCost: null },
        { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
      ],
    };

    const firstRes = await postOrder(payload);
    expect(firstRes.status).toBe(201);
    const first = firstRes.body.data as PurchaseOrderResponse;
    expect(first.poNo).toMatch(/^PO-\d{4,}$/);
    expect(first.status).toBe('draft');
    expect(first.sentAt).toBeNull();
    expect(first.supplierId).toBe(supplierId);
    expect(first.supplierName).toBe('เจริญผล ลิคเคอร์');
    expect(first.expectedTotal).toBe('17040.00');
    expect(first.lines).toMatchObject([
      {
        inventoryItemId: sodaId,
        itemName: 'Soda',
        unit: 'piece',
        containerName: null,
        purchaseUnit: null,
        unitsPerPurchase: null,
        qtyPurchaseUnits: '24.000',
        expectedUnitCost: null,
        lineTotal: null,
      },
      {
        inventoryItemId: jimBeamId,
        itemName: 'Jim Beam',
        unit: 'ml',
        containerName: 'ขวด',
        purchaseUnit: 'ลัง',
        unitsPerPurchase: '8400.000',
        qtyPurchaseUnits: '2.000',
        expectedUnitCost: '8520.00',
        lineTotal: '17040.00',
      },
    ]);

    const lineNos: Array<{ line_no: number }> = await dataSource.query(
      `SELECT line_no FROM purchase_order_line WHERE po_id = $1 ORDER BY line_no`,
      [first.id],
    );
    expect(lineNos.map((r) => r.line_no)).toEqual([1, 2]);

    const secondRes = await postOrder(payload);
    expect(secondRes.status).toBe(201);
    const second = secondRes.body.data as PurchaseOrderResponse;
    expect(Number(second.poNo.slice(3))).toBe(Number(first.poNo.slice(3)) + 1);
  });

  it('AC 7 (cases 3-8): rejects invalid PO create and PATCH payloads with 400 VALIDATION_ERROR without writing', async () => {
    await requirePurchasingTables();
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const draft = await createOrder(supplierId, null, [
      { inventoryItemId: sodaId, qtyPurchaseUnits: '10', expectedUnitCost: null },
    ]);

    const archivedSupplierRows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO supplier (name, is_active) VALUES ('ผู้ขายปิดใช้งาน', FALSE) RETURNING id`,
    );
    const archivedSupplierId = archivedSupplierRows[0]?.id;
    assert(archivedSupplierId, 'archived supplier inserted');

    const archivedItemRows: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, auto_86_enabled, is_active)
       VALUES ('Archived Gin', 'A', 'ml', false, FALSE)
       RETURNING id`,
    );
    const archivedItemId = archivedItemRows[0]?.id;
    assert(archivedItemId, 'archived item inserted');

    const tooManyLines = Array.from({ length: 101 }, (_, idx) => ({
      inventoryItemId: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      qtyPurchaseUnits: '1',
      expectedUnitCost: null,
    }));

    const beforeCounts = await orderTableCounts();

    const invalidCases: Array<[string, Record<string, unknown>]> = [
      ['3 empty lines', { supplierId, note: null, lines: [] }],
      ['3 101 lines', { supplierId, note: null, lines: tooManyLines }],
      ['4 zero qty', { supplierId, note: null, lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '0', expectedUnitCost: null }] }],
      ['4 over 3 decimals qty', { supplierId, note: null, lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1.2345', expectedUnitCost: null }] }],
      [
        '5 duplicate item',
        {
          supplierId,
          note: null,
          lines: [
            { inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null },
            { inventoryItemId: sodaId, qtyPurchaseUnits: '2', expectedUnitCost: null },
          ],
        },
      ],
      ['6 unknown item', { supplierId, note: null, lines: [{ inventoryItemId: UNKNOWN, qtyPurchaseUnits: '1', expectedUnitCost: null }] }],
      ['6 archived item', { supplierId, note: null, lines: [{ inventoryItemId: archivedItemId, qtyPurchaseUnits: '1', expectedUnitCost: null }] }],
      ['7 unknown supplier', { supplierId: UNKNOWN, note: null, lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }] }],
      ['7 archived supplier', { supplierId: archivedSupplierId, note: null, lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }] }],
      ['8 cost without 2 decimals', { supplierId, note: null, lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: '100' }] }],
      ['8 negative cost', { supplierId, note: null, lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: '-1.00' }] }],
    ];

    for (const [label, body] of invalidCases) {
      const postRes = await postOrder(body);
      expect(postRes.status, `POST ${label}`).toBe(400);
      expect(postRes.body.code, `POST ${label}`).toBe('VALIDATION_ERROR');

      const patchRes = await patchOrder(draft.id, body);
      expect(patchRes.status, `PATCH ${label}`).toBe(400);
      expect(patchRes.body.code, `PATCH ${label}`).toBe('VALIDATION_ERROR');
    }

    expect(await orderTableCounts()).toEqual(beforeCounts);
    const listAfter = await request(app.getHttpServer()).get('/api/purchasing/orders').set(auth()).expect(200);
    expect((listAfter.body.data as PurchaseOrderListResponse).items).toEqual([draft]);
  });

  it('AC 8: lists newest-first with cursor pagination, status filter, consistent counts, and 400 on unknown cursor', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const line = [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }];
    const poA = await createOrder(supplierId, 'A', line);
    const poB = await createOrder(supplierId, 'B', line);
    const poC = await createOrder(supplierId, 'C', line);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${poB.id}/send`).set(auth()).expect(200);

    const expectedCounts = { all: 3, draft: 2, sent: 1, received: 0, closed_short: 0, cancelled: 0 };

    const page1Res = await request(app.getHttpServer()).get('/api/purchasing/orders?limit=2').set(auth()).expect(200);
    const page1 = page1Res.body.data as PurchaseOrderListResponse;
    expect(page1.items.map((o) => o.id)).toEqual([poC.id, poB.id]);
    expect(page1.nextCursor).toBe(poB.id);
    expect(page1.counts).toEqual(expectedCounts);

    const page2Res = await request(app.getHttpServer())
      .get(`/api/purchasing/orders?limit=2&cursor=${page1.nextCursor}`)
      .set(auth())
      .expect(200);
    const page2 = page2Res.body.data as PurchaseOrderListResponse;
    expect(page2.items.map((o) => o.id)).toEqual([poA.id]);
    expect(page2.nextCursor).toBeNull();
    expect(page2.counts).toEqual(expectedCounts);

    const sentRes = await request(app.getHttpServer()).get('/api/purchasing/orders?status=sent').set(auth()).expect(200);
    const sentList = sentRes.body.data as PurchaseOrderListResponse;
    expect(sentList.items.map((o) => o.id)).toEqual([poB.id]);
    expect(sentList.counts).toEqual(expectedCounts);

    const badCursor = await request(app.getHttpServer())
      .get(`/api/purchasing/orders?cursor=${UNKNOWN}`)
      .set(auth());
    expect(badCursor.status).toBe(400);
    expect(badCursor.body.code).toBe('VALIDATION_ERROR');
  });

  it('AC 9: PATCH replaces lines, supplier and note on draft and sent while keeping status/sentAt, and refuses closed/cancelled POs', async () => {
    await requirePurchasingTables();
    const supplier1 = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const supplier2 = await createSupplier('ช้างทอง', null);
    const twoLines = [
      { inventoryItemId: sodaId, qtyPurchaseUnits: '24', expectedUnitCost: null },
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
    ];

    const draft = await createOrder(supplier1, null, twoLines);
    const sentInit = await createOrder(supplier1, null, twoLines);
    const sentAfterSend = (
      await request(app.getHttpServer()).post(`/api/purchasing/orders/${sentInit.id}/send`).set(auth()).expect(200)
    ).body.data.order as PurchaseOrderResponse;

    const poR = await createOrder(supplier1, null, twoLines);
    const poX = await createOrder(supplier1, null, twoLines);
    const poK = await createOrder(supplier1, null, twoLines);
    await dataSource.query(`UPDATE purchase_order SET status = 'received' WHERE id = $1`, [poR.id]);
    await dataSource.query(`UPDATE purchase_order SET status = 'closed_short' WHERE id = $1`, [poX.id]);
    await dataSource.query(`UPDATE purchase_order SET status = 'cancelled' WHERE id = $1`, [poK.id]);

    const patchBody = {
      supplierId: supplier2,
      note: 'ขอให้ส่งภายในอังคาร',
      lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '12', expectedUnitCost: null }],
    };

    const patchedDraftRes = await patchOrder(draft.id, patchBody);
    expect(patchedDraftRes.status).toBe(200);
    const patchedDraft = patchedDraftRes.body.data as PurchaseOrderResponse;
    expect(patchedDraft.status).toBe('draft');
    expect(patchedDraft.sentAt).toBeNull();
    expect(patchedDraft.supplierId).toBe(supplier2);
    expect(patchedDraft.note).toBe('ขอให้ส่งภายในอังคาร');
    expect(patchedDraft.lines).toHaveLength(1);
    expect(patchedDraft.lines[0]?.qtyPurchaseUnits).toBe('12.000');

    const draftLineNos: Array<{ line_no: number }> = await dataSource.query(
      `SELECT line_no FROM purchase_order_line WHERE po_id = $1 ORDER BY line_no`,
      [draft.id],
    );
    expect(draftLineNos.map((r) => r.line_no)).toEqual([1]);

    const patchedSentRes = await patchOrder(sentInit.id, patchBody);
    expect(patchedSentRes.status).toBe(200);
    const patchedSent = patchedSentRes.body.data as PurchaseOrderResponse;
    expect(patchedSent.status).toBe('sent');
    expect(patchedSent.sentAt).toBe(sentAfterSend.sentAt);
    expect(patchedSent.supplierId).toBe(supplier2);
    expect(patchedSent.note).toBe('ขอให้ส่งภายในอังคาร');
    expect(patchedSent.lines).toHaveLength(1);

    for (const closedId of [poR.id, poX.id, poK.id]) {
      const res = await patchOrder(closedId, patchBody);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('PO_NOT_OPEN');
    }
  });

  it('AC 10: send marks draft sent with exact Thai message (with and without contact/note), repeats idempotently, and refuses cancelled', async () => {
    const supplierWithContact = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const po = await createOrder(supplierWithContact, 'ขอให้ส่งภายใน อังคาร 18 พ.ย. ก่อน 16:00 นะครับ', [
      { inventoryItemId: sodaId, qtyPurchaseUnits: '24', expectedUnitCost: null },
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
    ]);

    const send1 = await request(app.getHttpServer()).post(`/api/purchasing/orders/${po.id}/send`).set(auth());
    expect(send1.status).toBe(200);
    const sent1 = send1.body.data as { order: PurchaseOrderResponse; message: string };
    expect(sent1.order.status).toBe('sent');
    expect(sent1.order.sentAt).toBeTypeOf('string');
    const bangkokDate = new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Bangkok',
    }).format(new Date(sent1.order.sentAt!));
    const expectedMessage = [
      'สวัสดีครับ คุณเอ็ม',
      `เดอะ ลอฟท์ บาร์ ขอสั่งของครับ (${po.poNo} · ${bangkokDate})`,
      '• Soda — 24 ชิ้น',
      '• Jim Beam — 2 ลัง (24 ขวด)',
      'ขอให้ส่งภายใน อังคาร 18 พ.ย. ก่อน 16:00 นะครับ',
      'ขอบคุณครับ — Beam',
    ].join('\n');
    expect(sent1.message).toBe(expectedMessage);

    const send2 = await request(app.getHttpServer()).post(`/api/purchasing/orders/${po.id}/send`).set(auth());
    expect(send2.status).toBe(200);
    const sent2 = send2.body.data as { order: PurchaseOrderResponse; message: string };
    expect(sent2.message).toBe(sent1.message);
    expect(sent2.order.sentAt).toBe(sent1.order.sentAt);

    const cancelledPo = await createOrder(supplierWithContact, null, [
      { inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null },
    ]);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${cancelledPo.id}/cancel`).set(auth()).expect(200);
    const sendCancelled = await request(app.getHttpServer())
      .post(`/api/purchasing/orders/${cancelledPo.id}/send`)
      .set(auth());
    expect(sendCancelled.status).toBe(409);
    expect(sendCancelled.body.code).toBe('PO_NOT_OPEN');

    const supplierNoContact = await createSupplier('ร้านไม่มีผู้ติดต่อ', null);
    const plainPo = await createOrder(supplierNoContact, null, [
      { inventoryItemId: sodaId, qtyPurchaseUnits: '5', expectedUnitCost: null },
    ]);
    const sendPlain = await request(app.getHttpServer())
      .post(`/api/purchasing/orders/${plainPo.id}/send`)
      .set(auth())
      .expect(200);
    const plainLines = (sendPlain.body.data.message as string).split('\n');
    expect(plainLines[0]).toBe('สวัสดีครับ');
    expect(plainLines).toHaveLength(4);
  });

  it('AC 11: unsend reverts sent to draft, leaves draft unchanged, and refuses cancelled', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const line = [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }];
    const sentPo = await createOrder(supplierId, null, line);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${sentPo.id}/send`).set(auth()).expect(200);

    const unsent = await request(app.getHttpServer()).post(`/api/purchasing/orders/${sentPo.id}/unsend`).set(auth());
    expect(unsent.status).toBe(200);
    expect((unsent.body.data as PurchaseOrderResponse).status).toBe('draft');
    expect((unsent.body.data as PurchaseOrderResponse).sentAt).toBeNull();

    const draftPo = await createOrder(supplierId, null, line);
    const unsendDraft = await request(app.getHttpServer())
      .post(`/api/purchasing/orders/${draftPo.id}/unsend`)
      .set(auth());
    expect(unsendDraft.status).toBe(200);
    expect(unsendDraft.body.data).toEqual(draftPo);

    const cancelledPo = await createOrder(supplierId, null, line);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${cancelledPo.id}/cancel`).set(auth()).expect(200);
    const unsendCancelled = await request(app.getHttpServer())
      .post(`/api/purchasing/orders/${cancelledPo.id}/unsend`)
      .set(auth());
    expect(unsendCancelled.status).toBe(409);
    expect(unsendCancelled.body.code).toBe('PO_NOT_OPEN');
  });

  it('AC 12: cancel moves draft and sent to cancelled, and refuses cancelled or received POs', async () => {
    await requirePurchasingTables();
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const line = [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }];
    const draftPo = await createOrder(supplierId, null, line);
    const sentPo = await createOrder(supplierId, null, line);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${sentPo.id}/send`).set(auth()).expect(200);
    const receivedPo = await createOrder(supplierId, null, line);
    await dataSource.query(`UPDATE purchase_order SET status = 'received' WHERE id = $1`, [receivedPo.id]);

    const cancelDraft = await request(app.getHttpServer()).post(`/api/purchasing/orders/${draftPo.id}/cancel`).set(auth());
    expect(cancelDraft.status).toBe(200);
    expect((cancelDraft.body.data as PurchaseOrderResponse).status).toBe('cancelled');

    const cancelSent = await request(app.getHttpServer()).post(`/api/purchasing/orders/${sentPo.id}/cancel`).set(auth());
    expect(cancelSent.status).toBe(200);
    expect((cancelSent.body.data as PurchaseOrderResponse).status).toBe('cancelled');

    const cancelAgain = await request(app.getHttpServer()).post(`/api/purchasing/orders/${draftPo.id}/cancel`).set(auth());
    expect(cancelAgain.status).toBe(409);
    expect(cancelAgain.body.code).toBe('PO_NOT_OPEN');

    const cancelReceived = await request(app.getHttpServer()).post(`/api/purchasing/orders/${receivedPo.id}/cancel`).set(auth());
    expect(cancelReceived.status).toBe(409);
    expect(cancelReceived.body.code).toBe('PO_NOT_OPEN');
  });

  it('AC 13 (orders): forbids Staff on all 6 routes and returns 404 for Owner on unknown or non-uuid ids', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const validBody = {
      supplierId,
      note: null,
      lines: [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }],
    };

    const staffId = await insertStaff(dataSource, 'Staff', 'พนักงาน');
    const staffAuth = { Authorization: `Bearer ${(await staffSession(app, staffId)).accessToken}` };

    const staffRequests = [
      request(app.getHttpServer()).get('/api/purchasing/orders').set(staffAuth),
      request(app.getHttpServer()).post('/api/purchasing/orders').set(staffAuth).send(validBody),
      request(app.getHttpServer()).patch(`/api/purchasing/orders/${UNKNOWN}`).set(staffAuth).send(validBody),
      request(app.getHttpServer()).post(`/api/purchasing/orders/${UNKNOWN}/send`).set(staffAuth),
      request(app.getHttpServer()).post(`/api/purchasing/orders/${UNKNOWN}/unsend`).set(staffAuth),
      request(app.getHttpServer()).post(`/api/purchasing/orders/${UNKNOWN}/cancel`).set(staffAuth),
    ];

    for (const res of await Promise.all(staffRequests)) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    for (const id of [UNKNOWN, 'abc']) {
      const patchRes = await patchOrder(id, validBody);
      expect(patchRes.status).toBe(404);
      expect(patchRes.body.code).toBe('NOT_FOUND');

      for (const action of ['send', 'unsend', 'cancel']) {
        const res = await request(app.getHttpServer()).post(`/api/purchasing/orders/${id}/${action}`).set(auth());
        expect(res.status).toBe(404);
        expect(res.body.code).toBe('NOT_FOUND');
      }
    }
  });

  it('AC 14: concurrent send and cancel never 500s and always ends cancelled (10 rounds)', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const line = [{ inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null }];

    for (let round = 0; round < 10; round += 1) {
      const draft = await createOrder(supplierId, null, line);
      const [sendRes, cancelRes] = await Promise.all([
        request(app.getHttpServer()).post(`/api/purchasing/orders/${draft.id}/send`).set(auth()),
        request(app.getHttpServer()).post(`/api/purchasing/orders/${draft.id}/cancel`).set(auth()),
      ]);
      expect(sendRes.status).not.toBe(500);
      expect(cancelRes.status).not.toBe(500);
      expect(cancelRes.status).toBe(200);
      if (sendRes.status !== 200) {
        expect(sendRes.status).toBe(409);
        expect(sendRes.body.code).toBe('PO_NOT_OPEN');
      }
      const [row]: Array<{ status: string }> = await dataSource.query(
        `SELECT status FROM purchase_order WHERE id = $1`,
        [draft.id],
      );
      expect(row?.status).toBe('cancelled');
    }
  });

  it('AC 14: FOR UPDATE row lock blocks send until a held transaction cancels the draft, then returns 409 PO_NOT_OPEN', async () => {
    await requirePurchasingTables();
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์', 'เอ็ม');
    const draft = await createOrder(supplierId, null, [
      { inventoryItemId: sodaId, qtyPurchaseUnits: '1', expectedUnitCost: null },
    ]);

    const runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(`SELECT id FROM purchase_order WHERE id = $1 FOR UPDATE`, [draft.id]);
      const sendPromise = request(app.getHttpServer())
        .post(`/api/purchasing/orders/${draft.id}/send`)
        .set(auth());
      await new Promise((resolve) => setTimeout(resolve, 100));
      await runner.query(`UPDATE purchase_order SET status = 'cancelled' WHERE id = $1`, [draft.id]);
      await runner.commitTransaction();

      const sendRes = await sendPromise;
      expect(sendRes.status).toBe(409);
      expect(sendRes.body.code).toBe('PO_NOT_OPEN');
      const [row]: Array<{ status: string }> = await dataSource.query(
        `SELECT status FROM purchase_order WHERE id = $1`,
        [draft.id],
      );
      expect(row?.status).toBe('cancelled');
    } catch (error) {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  function postOrder(body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).post('/api/purchasing/orders').set(auth()).send(body);
  }

  function patchOrder(id: string, body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).patch(`/api/purchasing/orders/${id}`).set(auth()).send(body);
  }

  async function createSupplier(name: string, contactName: string | null): Promise<string> {
    const res = await request(app.getHttpServer()).post('/api/purchasing/suppliers').set(auth()).send({
      name,
      contactName,
      phone: null,
      lineId: null,
      creditDays: 30,
      note: null,
    });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  async function createOrder(
    supplierId: string,
    note: string | null,
    lines: Array<{ inventoryItemId: string; qtyPurchaseUnits: string; expectedUnitCost: string | null }>,
  ): Promise<PurchaseOrderResponse> {
    const res = await postOrder({ supplierId, note, lines });
    expect(res.status).toBe(201);
    return res.body.data as PurchaseOrderResponse;
  }

  async function requirePurchasingTables(): Promise<void> {
    for (const table of ['supplier', 'purchase_order', 'purchase_order_line']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      assert(found?.reg === table, `${table} table exists`);
    }
  }

  async function orderTableCounts(): Promise<{ orders: number; lines: number }> {
    await requirePurchasingTables();
    const [o]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM purchase_order`);
    const [l]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM purchase_order_line`);
    return { orders: Number(o?.n), lines: Number(l?.n) };
  }

  async function resetState(): Promise<void> {
    for (const table of ['stock_receipt_line', 'stock_receipt', 'purchase_order_line', 'purchase_order']) {
      const [found]: Array<{ reg: string | null }> = await dataSource.query(`SELECT to_regclass($1) AS reg`, [table]);
      if (found?.reg) await dataSource.query(`DELETE FROM ${table}`);
    }
    await clearStaffAndVenue(dataSource);
    const [supplierTable]: Array<{ reg: string | null }> = await dataSource.query(
      `SELECT to_regclass('supplier') AS reg`,
    );
    if (supplierTable?.reg) await dataSource.query(`DELETE FROM supplier`);
  }
});
