import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap/configure-app.js';
import { seedMenu } from '../src/cli/seed-menu-catalog.js';
import { RedisService } from '../src/providers/redis/redis.service.js';
import { variantByName } from './customer-fixtures.js';
import { clearStaffAndVenue, insertStaff, staffSession } from './staff-session.js';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';

interface ReceiptLineResponse {
  id: string;
  inventoryItemId: string | null;
  description: string;
  qtyPurchaseUnits: string | null;
  qtyBaseUnits: string | null;
  lineTotal: string;
  unitCostBase: string | null;
  isExpense: boolean;
  overOrdered: boolean;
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
  cancelledAt: string | null;
  photoUrl: string | null;
  lines: ReceiptLineResponse[];
  createdAt: string;
}

interface ReceiptListResponse {
  items: ReceiptResponse[];
  nextCursor: string | null;
  counts: {
    all: number;
    unpaid: number;
    overdue: number;
  };
}

interface MenuItemResponse {
  id: string;
  name: string;
  availableNow: boolean;
  unavailableReason: string | null;
}

function bangkokDateOffset(days: number): string {
  const shifted = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(shifted);
}

describe('Purchasing receipts admin API (e2e, BRIEF-104 AC 1-10)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
  let accessToken: string;
  let jimBeamId: string;
  let limeId: string;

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

    const items: Array<{ id: string; name: string }> = await dataSource.query(
      `INSERT INTO inventory_item
         (name, category, unit, container_name, container_size, quantity_on_hand, average_cost, auto_86_enabled, purchase_unit, units_per_purchase)
       VALUES
         ('Jim Beam', 'A', 'ml', 'ขวด', 700, 700, 1.0000, true, 'ลัง', 8400),
         ('Lime', 'B', 'piece', NULL, NULL, 0, NULL, false, 'ถุง', 1000),
         ('Tonic', 'A', 'piece', 'ขวด', 1, 0, NULL, true, NULL, NULL),
         ('Soda', 'C', 'piece', NULL, NULL, 0, NULL, false, NULL, NULL)
       RETURNING id, name`,
    );
    const byName = new Map(items.map((item) => [item.name, item.id]));
    const jb = byName.get('Jim Beam');
    const lm = byName.get('Lime');
    assert(jb && lm && byName.has('Tonic') && byName.has('Soda'), 'P-14 fixture items inserted');
    jimBeamId = jb;
    limeId = lm;
  });

  it('AC 1: lists receipts newest first with paid, Bangkok date range, cursor paging, cancelledAt, and invariant counts', async () => {
    const yesterday = bangkokDateOffset(-1);
    const tomorrow = bangkokDateOffset(1);

    const r1 = await createExpenseCashBuy('ค่าน้ำแข็ง 1', { paid: true, dueDate: null });
    const r2 = await createExpenseCashBuy('ค่าน้ำแข็ง 2', { paid: true, dueDate: null });
    const r3 = await createExpenseCashBuy('ค่าน้ำแข็ง 3', { paid: false, dueDate: tomorrow });
    const r4 = await createExpenseCashBuy('ค่าน้ำแข็ง 4', { paid: false, dueDate: yesterday });
    const r5 = await createExpenseCashBuy('ค่าน้ำแข็ง 5', { paid: false, dueDate: tomorrow });

    const timestamps: Array<[string, string]> = [
      [r1.id, '2026-12-01T03:00:00Z'],
      [r2.id, '2026-12-01T16:59:00Z'],
      [r3.id, '2026-12-01T17:00:00Z'],
      [r4.id, '2026-12-03T05:00:00Z'],
      [r5.id, '2026-12-03T06:00:00Z'],
    ];
    for (const [id, receivedAt] of timestamps) {
      await dataSource.query(`UPDATE stock_receipt SET received_at = $2 WHERE id = $1`, [id, receivedAt]);
    }

    await cancelReceipt(r5.id).expect(200);

    const expectedCounts = { all: 5, unpaid: 2, overdue: 1 };

    const allRes = await listReceipts().expect(200);
    const allBody = allRes.body.data as ReceiptListResponse;
    expect(allBody.items.map((item) => item.id)).toEqual([r5.id, r4.id, r3.id, r2.id, r1.id]);
    expect(allBody.items[0]?.cancelledAt).not.toBeNull();
    expect(allBody.items.slice(1).every((item) => item.cancelledAt === null)).toBe(true);
    expect(allBody.counts).toEqual(expectedCounts);

    const unpaidRes = await listReceipts('paid=false').expect(200);
    const unpaidBody = unpaidRes.body.data as ReceiptListResponse;
    expect(unpaidBody.items.map((item) => item.id)).toEqual([r4.id, r3.id]);
    expect(unpaidBody.counts).toEqual(expectedCounts);

    const paidRes = await listReceipts('paid=true').expect(200);
    const paidBody = paidRes.body.data as ReceiptListResponse;
    expect(paidBody.items.map((item) => item.id)).toEqual([r2.id, r1.id]);
    expect(paidBody.counts).toEqual(expectedCounts);

    const dec1Res = await listReceipts('from=2026-12-01&to=2026-12-01').expect(200);
    const dec1Body = dec1Res.body.data as ReceiptListResponse;
    expect(dec1Body.items.map((item) => item.id)).toEqual([r2.id, r1.id]);
    expect(dec1Body.counts).toEqual(expectedCounts);

    const dec2Res = await listReceipts('from=2026-12-02&to=2026-12-02').expect(200);
    const dec2Body = dec2Res.body.data as ReceiptListResponse;
    expect(dec2Body.items.map((item) => item.id)).toEqual([r3.id]);
    expect(dec2Body.counts).toEqual(expectedCounts);

    const page1Res = await listReceipts('limit=2').expect(200);
    const page1 = page1Res.body.data as ReceiptListResponse;
    expect(page1.items.map((item) => item.id)).toEqual([r5.id, r4.id]);
    expect(page1.nextCursor).toBe(r4.id);
    expect(page1.counts).toEqual(expectedCounts);

    const page2Res = await listReceipts(`limit=2&cursor=${page1.nextCursor}`).expect(200);
    const page2 = page2Res.body.data as ReceiptListResponse;
    expect(page2.items.map((item) => item.id)).toEqual([r3.id, r2.id]);
    expect(page2.nextCursor).toBe(r2.id);
    expect(page2.counts).toEqual(expectedCounts);

    const page3Res = await listReceipts(`limit=2&cursor=${page2.nextCursor}`).expect(200);
    const page3 = page3Res.body.data as ReceiptListResponse;
    expect(page3.items.map((item) => item.id)).toEqual([r1.id]);
    expect(page3.nextCursor).toBeNull();
    expect(page3.counts).toEqual(expectedCounts);

    const pagedIds = [...page1.items, ...page2.items, ...page3.items].map((item) => item.id);
    expect(new Set(pagedIds).size).toBe(5);
  });

  it('AC 2: rejects invalid list query filters, limits, and unknown cursors with 400 VALIDATION_ERROR', async () => {
    const queries = [
      'from=2026-12-10&to=2026-12-09',
      'from=2026-13-01',
      'limit=0',
      'limit=101',
      `cursor=${UNKNOWN}`,
    ];
    for (const query of queries) {
      const res = await listReceipts(query).expect(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
  });

  it('AC 3: marks unpaid receipts paid (idempotently), preserves paymentMethod and dueDate, and enforces validation/state errors', async () => {
    const r1 = await createExpenseCashBuy('บิล 1', { paid: false, dueDate: '2026-12-31', paymentMethod: 'transfer' });
    const r2 = await createExpenseCashBuy('บิล 2', { paid: false, dueDate: '2026-12-31', paymentMethod: 'cash' });
    const r3 = await createExpenseCashBuy('บิล 3', { paid: false, dueDate: '2026-12-31', paymentMethod: 'cash' });
    await cancelReceipt(r3.id).expect(200);

    const beforeNow = Date.now();
    const res1 = await markPaid(r1.id, {}).expect(200);
    const body1 = res1.body.data as ReceiptResponse;
    expect(body1.paid).toBe(true);
    expect(body1.paidAt).not.toBeNull();
    expect(new Date(body1.paidAt as string).getTime()).toBeGreaterThanOrEqual(beforeNow - 5_000);
    expect(body1.paymentMethod).toBe('transfer');
    expect(body1.dueDate).toBe('2026-12-31');

    const futureIso = new Date(Date.now() + 3_600_000).toISOString();
    const futureRes = await markPaid(r2.id, { paidAt: futureIso }).expect(400);
    expect(futureRes.body.code).toBe('VALIDATION_ERROR');

    const pastIso = '2026-12-01T10:00:00.000Z';
    const res2 = await markPaid(r2.id, { paidAt: pastIso }).expect(200);
    const body2 = res2.body.data as ReceiptResponse;
    expect(body2.paid).toBe(true);
    expect(new Date(body2.paidAt as string).toISOString()).toBe(pastIso);

    const replayRes = await markPaid(r2.id, { paidAt: '2026-12-02T10:00:00.000Z' }).expect(200);
    expect(replayRes.body.data).toEqual(body2);

    const cancelledRes = await markPaid(r3.id, {}).expect(409);
    expect(cancelledRes.body.code).toBe('CONFLICT');

    const missingRes = await markPaid(UNKNOWN, {}).expect(404);
    expect(missingRes.body.code).toBe('NOT_FOUND');
  });

  it('AC 4: cancels a PO receipt, reverses stock + P-5 inverse average cost, inserts negative purchase ledger rows, reopens PO to sent, and leaves restock rows unchanged', async () => {
    const { receipt, po, sentAtBefore } = await receiveDefaultPo();
    await dataSource.query(
      `INSERT INTO restock_request (inventory_item_id, created_by, status)
       VALUES ($1, $2, 'pending')`,
      [limeId, ownerId],
    );
    const restockBefore = await dataSource.query(
      `SELECT id, status, updated_by FROM restock_request ORDER BY id`,
    );

    const cancelRes = await cancelReceipt(receipt.id).expect(200);
    const cancelled = cancelRes.body.data as ReceiptResponse;
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(cancelled.po).toEqual({ id: po.id, poNo: po.poNo, status: 'sent' });

    const items: Array<{ id: string; name: string; quantity_on_hand: string; average_cost: string | null }> =
      await dataSource.query(
        `SELECT id, name, quantity_on_hand, average_cost FROM inventory_item WHERE id = ANY($1::uuid[])`,
        [[jimBeamId, limeId]],
      );
    const byId = new Map(items.map((item) => [item.id, item]));
    expect(byId.get(jimBeamId)).toMatchObject({ quantity_on_hand: '700.000', average_cost: '0.9993' });
    expect(byId.get(limeId)).toMatchObject({ quantity_on_hand: '0.000', average_cost: '0.0500' });

    const reversals: Array<{
      inventory_item_id: string;
      tx_type: string;
      delta_quantity: string;
      unit_cost_snapshot: string | null;
      reason: string | null;
      reference_type: string;
      reference_id: string;
      created_by: string | null;
    }> = await dataSource.query(
      `SELECT inventory_item_id, tx_type, delta_quantity, unit_cost_snapshot, reason, reference_type, reference_id, created_by
       FROM inventory_transaction
       WHERE reference_id = $1 AND reason = 'receipt_cancel'`,
      [receipt.id],
    );
    expect(reversals).toHaveLength(2);
    const revByItem = new Map(reversals.map((row) => [row.inventory_item_id, row]));
    expect(revByItem.get(jimBeamId)).toMatchObject({
      tx_type: 'purchase',
      delta_quantity: '-16800.000',
      unit_cost_snapshot: '1.0143',
      reason: 'receipt_cancel',
      reference_type: 'stock_receipt',
      reference_id: receipt.id,
      created_by: ownerId,
    });
    expect(revByItem.get(limeId)).toMatchObject({
      tx_type: 'purchase',
      delta_quantity: '-3000.000',
      unit_cost_snapshot: '0.0500',
      reason: 'receipt_cancel',
      reference_type: 'stock_receipt',
      reference_id: receipt.id,
      created_by: ownerId,
    });

    const [receiptRow]: Array<{ cancelled_at: Date | null; cancelled_by: string | null }> = await dataSource.query(
      `SELECT cancelled_at, cancelled_by FROM stock_receipt WHERE id = $1`,
      [receipt.id],
    );
    expect(receiptRow?.cancelled_at).not.toBeNull();
    expect(receiptRow?.cancelled_by).toBe(ownerId);

    const [poRow]: Array<{ status: string; sent_at: Date | null }> = await dataSource.query(
      `SELECT status, sent_at FROM purchase_order WHERE id = $1`,
      [po.id],
    );
    expect(poRow?.status).toBe('sent');
    expect(poRow?.sent_at?.toISOString()).toBe(sentAtBefore);

    const restockAfter = await dataSource.query(
      `SELECT id, status, updated_by FROM restock_request ORDER BY id`,
    );
    expect(restockAfter).toEqual(restockBefore);
  });

  it('AC 5: keeps average cost when stock was consumed below q_in and flips auto-86 variant back to out_of_stock', async () => {
    const { receipt } = await receiveDefaultPo();
    await dataSource.query(`UPDATE inventory_item SET quantity_on_hand = 500 WHERE id = $1`, [jimBeamId]);

    await seedMenu(dataSource);
    const leo = await variantByName(dataSource, 'ลีโอขวด');
    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)
       VALUES ($1, $2, '45.000')`,
      [leo.variantId, jimBeamId],
    );

    await cancelReceipt(receipt.id).expect(200);

    const [jbRow]: Array<{ quantity_on_hand: string; average_cost: string | null }> = await dataSource.query(
      `SELECT quantity_on_hand, average_cost FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jbRow).toEqual({ quantity_on_hand: '-16300.000', average_cost: '1.0137' });

    const menuRes = await request(app.getHttpServer()).get('/api/menu/items').set(auth()).expect(200);
    const leoItem = (menuRes.body.data.items as MenuItemResponse[]).find((item) => item.name === 'ลีโอขวด');
    expect(leoItem?.availableNow).toBe(false);
    expect(leoItem?.unavailableReason).toBe('out_of_stock');
  });

  it('AC 6: blocks cancelling an earlier receipt with 409 RECEIPT_CANCEL_BLOCKED until the later receipt is cancelled', async () => {
    const first = await createJimBeamCashBuy();
    const second = await createJimBeamCashBuy();

    const blockedRes = await cancelReceipt(first.id).expect(409);
    expect(blockedRes.body.code).toBe('RECEIPT_CANCEL_BLOCKED');

    const [firstRow]: Array<{ cancelled_at: Date | null }> = await dataSource.query(
      `SELECT cancelled_at FROM stock_receipt WHERE id = $1`,
      [first.id],
    );
    expect(firstRow?.cancelled_at).toBeNull();
    const [jbAfterBlock]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jbAfterBlock?.quantity_on_hand).toBe('17500.000');

    await cancelReceipt(second.id).expect(200);
    await cancelReceipt(first.id).expect(200);

    const [jbAfterBoth]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jbAfterBoth?.quantity_on_hand).toBe('700.000');
  });

  it('AC 7: cancels an expense-only cash buy with no ledger row and no stock change', async () => {
    const expense = await createExpenseCashBuy('น้ำแข็ง 2 ถุง', { paid: true, dueDate: null });
    const [txBefore]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM inventory_transaction`);

    const res = await cancelReceipt(expense.id).expect(200);
    const body = res.body.data as ReceiptResponse;
    expect(body.cancelledAt).not.toBeNull();

    const [txAfter]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM inventory_transaction`);
    expect(txAfter?.n).toBe(txBefore?.n);
    const [jbRow]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jbRow?.quantity_on_hand).toBe('700.000');
  });

  it('AC 8a: sequential and concurrent cancels are idempotent, move stock once, and log receipt.cancelled once per receipt', async () => {
    const r1 = await createJimBeamCashBuy();
    const r2 = await createJimBeamCashBuy();

    const logged: string[] = [];
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      logged.push(String(message));
    });
    try {
      const seq1 = await cancelReceipt(r2.id).expect(200);
      const seq2 = await cancelReceipt(r2.id).expect(200);
      expect(seq2.body.data).toEqual(seq1.body.data);

      const [con1, con2] = await Promise.all([cancelReceipt(r1.id), cancelReceipt(r1.id)]);
      expect(con1.status).toBe(200);
      expect(con2.status).toBe(200);
      expect(con2.body.data).toEqual(con1.body.data);
    } finally {
      logSpy.mockRestore();
    }

    const r1Logs = logged.filter((line) => line.includes('receipt.cancelled') && line.includes(r1.id));
    const r2Logs = logged.filter((line) => line.includes('receipt.cancelled') && line.includes(r2.id));
    expect(r1Logs).toHaveLength(1);
    expect(r2Logs).toHaveLength(1);

    const [revCount]: Array<{ n: string }> = await dataSource.query(
      `SELECT COUNT(*) AS n FROM inventory_transaction WHERE reason = 'receipt_cancel'`,
    );
    expect(Number(revCount?.n)).toBe(2);

    const [jbRow]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jbRow?.quantity_on_hand).toBe('700.000');
  });

  it('AC 8b: concurrent mark-paid calls are idempotent and concurrent cancel + mark-paid never 500s', async () => {
    const r4 = await createExpenseCashBuy('บิล 4', { paid: false, dueDate: '2026-12-31' });
    const r5 = await createExpenseCashBuy('บิล 5', { paid: false, dueDate: '2026-12-31' });

    const [p1, p2] = await Promise.all([markPaid(r4.id, {}), markPaid(r4.id, {})]);
    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    expect(p2.body.data).toEqual(p1.body.data);

    const [cancelRes, payRes] = await Promise.all([cancelReceipt(r5.id), markPaid(r5.id, {})]);
    expect(cancelRes.status).toBe(200);
    expect([200, 409]).toContain(payRes.status);
    if (payRes.status === 409) {
      expect(payRes.body.code).toBe('CONFLICT');
    }
  });

  it('AC 9: concurrent cancel and new cash buy on the same item over 10 rounds never 500s and keeps quantities exact', async () => {
    let expectedQty = 700;
    for (let round = 0; round < 10; round += 1) {
      const earlier = await createJimBeamCashBuy();
      expectedQty += 8400;

      const [cancelRes, newRes] = await Promise.all([
        cancelReceipt(earlier.id),
        postReceipt({
          clientKey: randomUUID(),
          source: 'cash_buy',
          poId: null,
          supplierId: null,
          lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '1', lineTotal: '8520.00' }],
          paymentMethod: 'cash',
          paid: true,
          dueDate: null,
          photoKey: null,
        }),
      ]);

      expect(newRes.status, `round ${round} cash buy`).toBe(201);
      expectedQty += 8400;
      expect([200, 409], `round ${round} cancel`).toContain(cancelRes.status);
      if (cancelRes.status === 200) {
        expectedQty -= 8400;
      } else {
        expect(cancelRes.body.code).toBe('RECEIPT_CANCEL_BLOCKED');
      }

      const [jbRow]: Array<{ quantity_on_hand: string }> = await dataSource.query(
        `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
        [jimBeamId],
      );
      expect(jbRow?.quantity_on_hand, `round ${round} qty`).toBe(`${expectedQty}.000`);
    }
  });

  it('AC 10: forbids Staff on list, mark-paid, and cancel routes when an Owner exists', async () => {
    const receipt = await createExpenseCashBuy('บิล staff test', { paid: false, dueDate: '2026-12-31' });
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    const staffToken = (await staffSession(app, staffId)).accessToken;
    const staffAuth = { Authorization: `Bearer ${staffToken}` };

    const listRes = await request(app.getHttpServer()).get('/api/purchasing/receipts').set(staffAuth);
    expect(listRes.status).toBe(403);
    expect(listRes.body.code).toBe('FORBIDDEN');

    const payRes = await request(app.getHttpServer())
      .post(`/api/purchasing/receipts/${receipt.id}/mark-paid`)
      .set(staffAuth)
      .send({});
    expect(payRes.status).toBe(403);
    expect(payRes.body.code).toBe('FORBIDDEN');

    const cancelRes = await request(app.getHttpServer())
      .post(`/api/purchasing/receipts/${receipt.id}/cancel`)
      .set(staffAuth);
    expect(cancelRes.status).toBe(403);
    expect(cancelRes.body.code).toBe('FORBIDDEN');
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  function listReceipts(query = ''): request.Test {
    const suffix = query ? `?${query}` : '';
    return request(app.getHttpServer()).get(`/api/purchasing/receipts${suffix}`).set(auth());
  }

  function markPaid(id: string, body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).post(`/api/purchasing/receipts/${id}/mark-paid`).set(auth()).send(body);
  }

  function cancelReceipt(id: string): request.Test {
    return request(app.getHttpServer()).post(`/api/purchasing/receipts/${id}/cancel`).set(auth());
  }

  function postReceipt(body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).post('/api/purchasing/receipts').set(auth()).send(body);
  }

  async function createExpenseCashBuy(
    description: string,
    opts: { paid: boolean; dueDate: string | null; paymentMethod?: 'cash' | 'transfer' },
  ): Promise<ReceiptResponse> {
    const res = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: null, description, qtyPurchaseUnits: null, lineTotal: '100.00' }],
      paymentMethod: opts.paymentMethod ?? 'cash',
      paid: opts.paid,
      dueDate: opts.dueDate,
      photoKey: null,
    });
    expect(res.status).toBe(201);
    return res.body.data as ReceiptResponse;
  }

  async function createJimBeamCashBuy(): Promise<ReceiptResponse> {
    const res = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '1', lineTotal: '8520.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    });
    expect(res.status).toBe(201);
    return res.body.data as ReceiptResponse;
  }

  async function receiveDefaultPo(): Promise<{
    receipt: ReceiptResponse;
    po: { id: string; poNo: string };
    sentAtBefore: string;
  }> {
    const supRes = await request(app.getHttpServer())
      .post('/api/purchasing/suppliers')
      .set(auth())
      .send({ name: 'เจริญผล ลิคเคอร์', contactName: null, phone: null, lineId: null, creditDays: 30, note: null });
    expect(supRes.status).toBe(201);
    const supplierId = supRes.body.data.id as string;

    const poRes = await request(app.getHttpServer())
      .post('/api/purchasing/orders')
      .set(auth())
      .send({
        supplierId,
        note: null,
        lines: [
          { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
          { inventoryItemId: limeId, qtyPurchaseUnits: '3', expectedUnitCost: '50.00' },
        ],
      });
    expect(poRes.status).toBe(201);
    const po = poRes.body.data as { id: string; poNo: string };

    const recRes = await postReceipt({
      clientKey: randomUUID(),
      source: 'po',
      poId: po.id,
      supplierId: null,
      lines: [
        { inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' },
        { inventoryItemId: limeId, description: null, qtyPurchaseUnits: '3', lineTotal: '150.00' },
      ],
      paymentMethod: 'transfer',
      paid: false,
      dueDate: '2026-12-31',
      photoKey: null,
    });
    expect(recRes.status).toBe(201);

    const [poRow]: Array<{ sent_at: Date }> = await dataSource.query(
      `SELECT sent_at FROM purchase_order WHERE id = $1`,
      [po.id],
    );
    assert(poRow, 'received PO row exists');
    return {
      receipt: recRes.body.data as ReceiptResponse,
      po,
      sentAtBefore: poRow.sent_at.toISOString(),
    };
  }
});
