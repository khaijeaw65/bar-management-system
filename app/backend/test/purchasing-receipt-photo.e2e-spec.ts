import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { FakeStorage } from './fake-storage.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const MB = 1024 * 1024;

interface UploadUrlResponse {
  url: string;
  fields: Record<string, string>;
  key: string;
  expiresAt: string;
}

interface ReceiptResponse {
  id: string;
  source: 'po' | 'cash_buy';
  po: { id: string; poNo: string; status: string } | null;
  supplierId: string | null;
  supplierName: string | null;
  receivedAt: string;
  total: string;
  paymentMethod: 'transfer' | 'cash';
  paid: boolean;
  dueDate: string | null;
  paidAt: string | null;
  photoUrl: string | null;
  lines: Array<{ id: string }>;
  createdAt: string;
}

describe('Purchasing receipt photos and concurrent cash-buy idempotency (e2e, BRIEF-098 AC 9(d), 12)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;
  let limeId: string;
  const storage = new FakeStorage();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();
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
    storage.objects.clear();
    storage.failCopy = false;
    storage.failRemove = false;
    storage.failRead = false;
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);

    const [lime]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, quantity_on_hand, auto_86_enabled, purchase_unit, units_per_purchase)
       VALUES ('Lime', 'B', 'piece', 0, false, 'ถุง', 1000)
       RETURNING id`,
    );
    assert(lime, 'Lime fixture inserted');
    limeId = lime.id;
  });

  it('AC 12: presigns upload URL, attaches uploaded photo to receipts/<id>/, removes tmp key, and rejects invalid photoKeys (rule 13)', async () => {
    const slotRes = await request(app.getHttpServer())
      .post('/api/purchasing/receipts/image-upload-url')
      .set(auth())
      .send({ contentType: 'image/jpeg' });
    expect(slotRes.status).toBe(200);
    const slot = slotRes.body.data as UploadUrlResponse;
    expect(slot.key).toMatch(/^tmp\/[0-9a-f-]{36}\.jpg$/);
    expect(slot.fields['Content-Type']).toBe('image/jpeg');
    expect(Date.parse(slot.expiresAt)).toBeGreaterThan(Date.now() + 4 * 60 * 1000);
    expect(Date.parse(slot.expiresAt)).toBeLessThan(Date.now() + 6 * 60 * 1000);

    storage.upload(slot.key, 1000, 'image/jpeg');

    const createRes = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: slot.key,
    });
    expect(createRes.status).toBe(201);
    const receipt = createRes.body.data as ReceiptResponse;
    expect(receipt.photoUrl).not.toBeNull();

    const [dbRow]: Array<{ photo_key: string | null }> = await dataSource.query(
      `SELECT photo_key FROM stock_receipt WHERE id = $1`,
      [receipt.id],
    );
    expect(dbRow?.photo_key).toMatch(new RegExp(`^receipts/${receipt.id}/[0-9a-f-]{36}\\.jpg$`));
    expect(receipt.photoUrl).toContain(dbRow?.photo_key ?? '');
    expect(storage.objects.has(slot.key)).toBe(false);
    expect(storage.keys('receipts/')).toEqual([dbRow?.photo_key]);

    // P-10 rule 13: not issued by us, never uploaded, wrong content type, over 5 MB
    const missingKey = await presignKey('image/jpeg');
    const badTypeKey = await presignKey('image/jpeg');
    storage.upload(badTypeKey, 1000, 'text/plain');
    const oversizedKey = await presignKey('image/jpeg');
    storage.upload(oversizedKey, 5 * MB + 1, 'image/jpeg');

    const beforeReceipts = await receiptCount();
    const beforeCopies = storage.keys('receipts/');
    for (const [label, photoKey] of [
      ['foreign tmp key', 'tmp/not-ours.jpg'],
      ['missing upload', missingKey],
      ['wrong content type', badTypeKey],
      ['oversized upload', oversizedKey],
    ] as const) {
      const badRes = await postReceipt({
        clientKey: randomUUID(),
        source: 'cash_buy',
        poId: null,
        supplierId: null,
        lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }],
        paymentMethod: 'cash',
        paid: true,
        dueDate: null,
        photoKey,
      });
      expect(badRes.status, label).toBe(400);
      expect(badRes.body.code, label).toBe('VALIDATION_ERROR');
    }
    expect(await receiptCount()).toBe(beforeReceipts);
    expect(storage.keys('receipts/')).toEqual(beforeCopies);
  });

  it('AC 9(d): concurrent cash buy with the same clientKey and photo creates one receipt, moves stock once, and leaves one photo copy', async () => {
    const slotKey = await presignKey('image/jpeg');
    storage.upload(slotKey, 1000, 'image/jpeg');
    const clientKey = randomUUID();
    const payload = {
      clientKey,
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: slotKey,
    };

    const [resA, resB] = await Promise.all([postReceipt(payload), postReceipt(payload)]);
    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    const bodyA = resA.body.data as ReceiptResponse;
    const bodyB = resB.body.data as ReceiptResponse;
    expect(bodyA.photoUrl).not.toBeNull();
    expect(bodyB.photoUrl).not.toBeNull();
    expect(withoutPhotoUrl(bodyB)).toEqual(withoutPhotoUrl(bodyA));

    expect(await receiptCount()).toBe(1);
    const [txCount]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM inventory_transaction`);
    expect(Number(txCount?.n)).toBe(1);
    const [limeRow]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [limeId],
    );
    expect(limeRow?.quantity_on_hand).toBe('1000.000');

    const copies = storage.keys('receipts/');
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatch(new RegExp(`^receipts/${bodyA.id}/[0-9a-f-]{36}\\.jpg$`));
  });

  it('AC 9(d) TX-3 unique index: concurrent expense-only cash buy with the same clientKey and photo leaves one receipt and one photo copy', async () => {
    const slotKey = await presignKey('image/jpeg');
    storage.upload(slotKey, 1000, 'image/jpeg');
    const clientKey = randomUUID();
    const payload = {
      clientKey,
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: null, description: 'น้ำแข็ง 2 ถุง', qtyPurchaseUnits: null, lineTotal: '40.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: slotKey,
    };

    const [resA, resB] = await Promise.all([postReceipt(payload), postReceipt(payload)]);
    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    const bodyA = resA.body.data as ReceiptResponse;
    const bodyB = resB.body.data as ReceiptResponse;
    expect(withoutPhotoUrl(bodyB)).toEqual(withoutPhotoUrl(bodyA));

    expect(await receiptCount()).toBe(1);
    const copies = storage.keys('receipts/');
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatch(new RegExp(`^receipts/${bodyA.id}/[0-9a-f-]{36}\\.jpg$`));
  });

  function withoutPhotoUrl(receipt: ReceiptResponse): Omit<ReceiptResponse, 'photoUrl'> {
    return {
      id: receipt.id,
      source: receipt.source,
      po: receipt.po,
      supplierId: receipt.supplierId,
      supplierName: receipt.supplierName,
      receivedAt: receipt.receivedAt,
      total: receipt.total,
      paymentMethod: receipt.paymentMethod,
      paid: receipt.paid,
      dueDate: receipt.dueDate,
      paidAt: receipt.paidAt,
      lines: receipt.lines,
      createdAt: receipt.createdAt,
    };
  }

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  function postReceipt(body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).post('/api/purchasing/receipts').set(auth()).send(body);
  }

  async function presignKey(contentType: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/purchasing/receipts/image-upload-url')
      .set(auth())
      .send({ contentType })
      .expect(200);
    return (res.body.data as UploadUrlResponse).key;
  }

  async function receiptCount(): Promise<number> {
    const [row]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM stock_receipt`);
    return Number(row?.n);
  }
});
