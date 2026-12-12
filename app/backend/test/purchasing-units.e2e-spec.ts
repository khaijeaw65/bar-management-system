import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

// BRIEF-110 / DEFECT-018 / DR-054 A: `units_per_purchase` is base units per purchase unit, as the stock editor stores it.
// The item is created through the stock API (the editor's path), never by SQL — SQL fixtures hid the defect.

interface ReceiptLineResponse {
  inventoryItemId: string | null;
  qtyPurchaseUnits: string | null;
  qtyBaseUnits: string | null;
  lineTotal: string;
  unitCostBase: string | null;
}

interface StockItemResponse {
  id: string;
  name: string;
  quantityOnHand: string;
  averageCost: string | null;
}

interface PoLineResponse {
  inventoryItemId: string;
  unitsPerPurchase: string | null;
  containerSize: string | null;
}

const GIN = {
  name: 'Gin',
  category: 'A',
  unit: 'ml',
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: null,
  auto86Enabled: false,
  purchaseUnit: 'ลัง',
  unitsPerPurchase: '8400',
};

describe('Purchasing units per purchase = base units (e2e, BRIEF-110 AC 1, 2, 4)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let accessToken: string;
  let ginId: string;
  let supplierId: string;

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
    const ownerId = await insertStaff(dataSource, 'Beam', 'เจ้าของ');
    accessToken = (await staffSession(app, ownerId)).accessToken;
    await dataSource.query(`INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')`);

    const itemRes = await request(app.getHttpServer()).post('/api/inventory/items').set(auth()).send(GIN);
    expect(itemRes.status).toBe(201);
    const item = itemRes.body.data as StockItemResponse & { unitsPerPurchase: string };
    expect(item.unitsPerPurchase).toBe('8400.000');
    ginId = item.id;

    const supRes = await request(app.getHttpServer())
      .post('/api/purchasing/suppliers')
      .set(auth())
      .send({ name: 'เจริญผล', contactName: null, phone: null, lineId: null, creditDays: 30, note: null });
    expect(supRes.status).toBe(201);
    supplierId = supRes.body.data.id as string;
  });

  it('AC 1 (repro) + AC 4: 1 ลัง = 12 ขวด of 700 ml adds 8400 ml; message says 12 ขวด; PO line carries containerSize', async () => {
    const poId = await receiveOneCase();

    const list = await request(app.getHttpServer()).get('/api/purchasing/orders').set(auth());
    expect(list.status).toBe(200);
    const orders = (list.body.data as { items: Array<{ id: string; lines: PoLineResponse[] }> }).items;
    const ginLine = orders.find((order) => order.id === poId)?.lines.find((line) => line.inventoryItemId === ginId);
    expect(ginLine).toMatchObject({ unitsPerPurchase: '8400.000', containerSize: '700.000' });
  });

  it('AC 2: a cash buy of 1 ลัง Gin adds 8400 ml at the same average cost', async () => {
    await receiveOneCase();

    const res = await request(app.getHttpServer())
      .post('/api/purchasing/receipts')
      .set(auth())
      .send({
        clientKey: randomUUID(),
        source: 'cash_buy',
        poId: null,
        supplierId: null,
        lines: [{ inventoryItemId: ginId, description: null, qtyPurchaseUnits: '1', lineTotal: '8400.00' }],
        paymentMethod: 'cash',
        paid: true,
        dueDate: null,
        photoKey: null,
      });
    expect(res.status).toBe(201);
    const lines = res.body.data.lines as ReceiptLineResponse[];
    expect(lines[0]).toMatchObject({ qtyBaseUnits: '8400.000' });
    expect(await gin()).toMatchObject({ quantityOnHand: '16800.000', averageCost: '1.0000' });
  });

  /** AC 1: PO 1 ลัง @ 8400.00 → send → receive in full, unpaid. Returns the PO id. */
  async function receiveOneCase(): Promise<string> {
    const poRes = await request(app.getHttpServer())
      .post('/api/purchasing/orders')
      .set(auth())
      .send({ supplierId, note: null, lines: [{ inventoryItemId: ginId, qtyPurchaseUnits: '1', expectedUnitCost: '8400.00' }] });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.data.id as string;

    const send = await request(app.getHttpServer()).post(`/api/purchasing/orders/${poId}/send`).set(auth());
    expect(send.status).toBe(200);
    expect((send.body.data.message as string).split('\n')).toContain('• Gin — 1 ลัง (12 ขวด)');

    const res = await request(app.getHttpServer())
      .post('/api/purchasing/receipts')
      .set(auth())
      .send({
        clientKey: randomUUID(),
        source: 'po',
        poId,
        supplierId: null,
        lines: [{ inventoryItemId: ginId, description: null, qtyPurchaseUnits: '1', lineTotal: '8400.00' }],
        paymentMethod: 'transfer',
        paid: false,
        dueDate: '2026-12-31',
        photoKey: null,
      });
    expect(res.status).toBe(201);
    const lines = res.body.data.lines as ReceiptLineResponse[];
    expect(lines[0]).toMatchObject({ qtyBaseUnits: '8400.000', unitCostBase: '1.0000' });
    expect(await gin()).toMatchObject({ quantityOnHand: '8400.000', averageCost: '1.0000' });
    return poId;
  }

  async function gin(): Promise<StockItemResponse | undefined> {
    const res = await request(app.getHttpServer()).get('/api/inventory/items?q=gin').set(auth());
    expect(res.status).toBe(200);
    return (res.body.data as StockItemResponse[]).find((item) => item.id === ginId);
  }

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }
});
