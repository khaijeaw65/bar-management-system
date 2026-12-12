import './set-auth-env.js';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { assert } from 'vitest';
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
  photoUrl: string | null;
  lines: ReceiptLineResponse[];
  createdAt: string;
}

interface MenuItemResponse {
  id: string;
  name: string;
  availableNow: boolean;
  unavailableReason: string | null;
  variants: Array<{
    id: string;
    name: string;
    isAvailable: boolean;
    blockedBy?: Array<{ inventoryItemId: string }>;
  }>;
}

describe('Purchasing receipts API (e2e, BRIEF-098 AC 1-11, 13)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerId: string;
  let accessToken: string;
  let jimBeamId: string;
  let limeId: string;
  let tonicId: string;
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
    await clearStaffAndVenue(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await clearStaffAndVenue(dataSource);
    await app.get(RedisService).client.flushdb();
    // Insert an Owner first so PermissionsGuard enforces permissions.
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
    const tn = byName.get('Tonic');
    const sd = byName.get('Soda');
    assert(jb && lm && tn && sd, 'P-17 fixture items inserted');
    jimBeamId = jb;
    limeId = lm;
    tonicId = tn;
    sodaId = sd;
  });

  it('AC 1: receives a draft PO in full, updates stock + X4 average cost + purchase ledger, and marks PO received with sent_at', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์');
    const po = await createOrder(supplierId, [
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
      { inventoryItemId: limeId, qtyPurchaseUnits: '3', expectedUnitCost: '50.00' },
    ]);

    const res = await postReceipt({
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

    expect(res.status).toBe(201);
    const receipt = res.body.data as ReceiptResponse;
    expect(receipt.source).toBe('po');
    expect(receipt.supplierId).toBe(supplierId);
    expect(receipt.supplierName).toBe('เจริญผล ลิคเคอร์');
    expect(receipt.total).toBe('17190.00');
    expect(receipt.paymentMethod).toBe('transfer');
    expect(receipt.paid).toBe(false);
    expect(receipt.dueDate).toBe('2026-12-31');
    expect(receipt.paidAt).toBeNull();
    expect(receipt.photoUrl).toBeNull();
    expect(receipt.po).toEqual({ id: po.id, poNo: po.poNo, status: 'received' });
    expect(receipt.lines).toMatchObject([
      {
        inventoryItemId: jimBeamId,
        description: 'Jim Beam',
        qtyPurchaseUnits: '2.000',
        qtyBaseUnits: '16800.000',
        lineTotal: '17040.00',
        unitCostBase: '1.0143',
        isExpense: false,
        overOrdered: false,
      },
      {
        inventoryItemId: limeId,
        description: 'Lime',
        qtyPurchaseUnits: '3.000',
        qtyBaseUnits: '3000.000',
        lineTotal: '150.00',
        unitCostBase: '0.0500',
        isExpense: false,
        overOrdered: false,
      },
    ]);

    const itemRows: Array<{ id: string; quantity_on_hand: string; average_cost: string | null }> =
      await dataSource.query(
        `SELECT id, quantity_on_hand, average_cost FROM inventory_item WHERE id = ANY($1::uuid[])`,
        [[jimBeamId, limeId]],
      );
    const jbRow = itemRows.find((r) => r.id === jimBeamId);
    const limeRow = itemRows.find((r) => r.id === limeId);
    expect(jbRow).toMatchObject({ quantity_on_hand: '17500.000', average_cost: '1.0137' });
    expect(limeRow).toMatchObject({ quantity_on_hand: '3000.000', average_cost: '0.0500' });

    const txRows: Array<{
      inventory_item_id: string;
      tx_type: string;
      delta_quantity: string;
      unit_cost_snapshot: string | null;
      reference_type: string | null;
      reference_id: string | null;
      created_by: string | null;
    }> = await dataSource.query(
      `SELECT inventory_item_id, tx_type, delta_quantity, unit_cost_snapshot, reference_type, reference_id, created_by
       FROM inventory_transaction
       WHERE reference_id = $1
       ORDER BY delta_quantity DESC`,
      [receipt.id],
    );
    expect(txRows).toEqual([
      {
        inventory_item_id: jimBeamId,
        tx_type: 'purchase',
        delta_quantity: '16800.000',
        unit_cost_snapshot: '1.0143',
        reference_type: 'stock_receipt',
        reference_id: receipt.id,
        created_by: ownerId,
      },
      {
        inventory_item_id: limeId,
        tx_type: 'purchase',
        delta_quantity: '3000.000',
        unit_cost_snapshot: '0.0500',
        reference_type: 'stock_receipt',
        reference_id: receipt.id,
        created_by: ownerId,
      },
    ]);

    const [poRow]: Array<{ status: string; sent_at: Date | null }> = await dataSource.query(
      `SELECT status, sent_at FROM purchase_order WHERE id = $1`,
      [po.id],
    );
    expect(poRow?.status).toBe('received');
    expect(poRow?.sent_at).not.toBeNull();
  });

  it('AC 2: receiving a sent PO with one omitted item and one over-received line closes it as closed_short and flags overOrdered', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์');
    const po = await createOrder(supplierId, [
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
      { inventoryItemId: limeId, qtyPurchaseUnits: '3', expectedUnitCost: '50.00' },
      { inventoryItemId: tonicId, qtyPurchaseUnits: '6', expectedUnitCost: '20.00' },
    ]);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${po.id}/send`).set(auth()).expect(200);

    const res = await postReceipt({
      clientKey: randomUUID(),
      source: 'po',
      poId: po.id,
      supplierId: null,
      lines: [
        { inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '3', lineTotal: '25560.00' },
        { inventoryItemId: limeId, description: null, qtyPurchaseUnits: '3', lineTotal: '150.00' },
      ],
      paymentMethod: 'transfer',
      paid: true,
      dueDate: null,
      photoKey: null,
    });

    expect(res.status).toBe(201);
    const receipt = res.body.data as ReceiptResponse;
    expect(receipt.po).toEqual({ id: po.id, poNo: po.poNo, status: 'closed_short' });
    expect(receipt.lines).toHaveLength(2);
    expect(receipt.lines[0]?.overOrdered).toBe(true);
    expect(receipt.lines[1]?.overOrdered).toBe(false);
    expect(receipt.lines.some((line) => line.inventoryItemId === tonicId)).toBe(false);

    const [poRow]: Array<{ status: string }> = await dataSource.query(
      `SELECT status FROM purchase_order WHERE id = $1`,
      [po.id],
    );
    expect(poRow?.status).toBe('closed_short');
  });

  it('AC 3: when quantity_on_hand <= 0, average_cost becomes the incoming unitCostBase (X4 q_old <= 0 branch)', async () => {
    await dataSource.query(`UPDATE inventory_item SET quantity_on_hand = -50.000, average_cost = 2.0000 WHERE id = $1`, [
      limeId,
    ]);

    const res = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '60.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    });

    expect(res.status).toBe(201);
    const [row]: Array<{ quantity_on_hand: string; average_cost: string | null }> = await dataSource.query(
      `SELECT quantity_on_hand, average_cost FROM inventory_item WHERE id = $1`,
      [limeId],
    );
    expect(row).toEqual({ quantity_on_hand: '950.000', average_cost: '0.0600' });
  });

  it('AC 4: receiving fulfils pending and acknowledged restock requests for that item and leaves others untouched', async () => {
    const inserted: Array<{ id: string; inventory_item_id: string; status: string }> = await dataSource.query(
      `INSERT INTO restock_request (inventory_item_id, status)
       VALUES
         ($1, 'pending'),
         ($1, 'acknowledged'),
         ($1, 'fulfilled'),
         ($2, 'pending')
       RETURNING id, inventory_item_id, status`,
      [jimBeamId, limeId],
    );
    const jbPending = inserted[0];
    const jbAck = inserted[1];
    const jbFulfilled = inserted[2];
    const limePending = inserted[3];
    assert(jbPending && jbAck && jbFulfilled && limePending, 'restock fixtures inserted');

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

    const rows: Array<{ id: string; status: string; updated_by: string | null }> = await dataSource.query(
      `SELECT id, status, updated_by FROM restock_request WHERE id = ANY($1::uuid[])`,
      [[jbPending.id, jbAck.id, jbFulfilled.id, limePending.id]],
    );
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(byId.get(jbPending.id)).toEqual({ id: jbPending.id, status: 'fulfilled', updated_by: ownerId });
    expect(byId.get(jbAck.id)).toEqual({ id: jbAck.id, status: 'fulfilled', updated_by: ownerId });
    expect(byId.get(jbFulfilled.id)).toEqual({ id: jbFulfilled.id, status: 'fulfilled', updated_by: null });
    expect(byId.get(limePending.id)).toEqual({ id: limePending.id, status: 'pending', updated_by: null });
  });

  it('AC 5: cash buy moves A/B stock only, marks C and expense lines isExpense with no ledger rows, and allows null supplierId', async () => {
    const supplierId = await createSupplier('แม็คโคร สาทร');

    const res = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId,
      lines: [
        { inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' },
        { inventoryItemId: limeId, description: null, qtyPurchaseUnits: '3', lineTotal: '150.00' },
        { inventoryItemId: sodaId, description: null, qtyPurchaseUnits: '5', lineTotal: '100.00' },
        { inventoryItemId: null, description: 'น้ำแข็ง 2 ถุง', qtyPurchaseUnits: null, lineTotal: '40.00' },
      ],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    });

    expect(res.status).toBe(201);
    const receipt = res.body.data as ReceiptResponse;
    expect(receipt.source).toBe('cash_buy');
    expect(receipt.po).toBeNull();
    expect(receipt.supplierId).toBe(supplierId);
    expect(receipt.supplierName).toBe('แม็คโคร สาทร');
    expect(receipt.total).toBe('17330.00');
    expect(receipt.paid).toBe(true);
    expect(receipt.paidAt).not.toBeNull();
    expect(receipt.dueDate).toBeNull();
    expect(receipt.lines).toMatchObject([
      { inventoryItemId: jimBeamId, description: 'Jim Beam', isExpense: false, unitCostBase: '1.0143' },
      { inventoryItemId: limeId, description: 'Lime', isExpense: false, unitCostBase: '0.0500' },
      {
        inventoryItemId: sodaId,
        description: 'Soda',
        qtyPurchaseUnits: '5.000',
        qtyBaseUnits: '5.000',
        unitCostBase: null,
        isExpense: true,
        overOrdered: false,
      },
      {
        inventoryItemId: null,
        description: 'น้ำแข็ง 2 ถุง',
        qtyPurchaseUnits: null,
        qtyBaseUnits: null,
        unitCostBase: null,
        isExpense: true,
        overOrdered: false,
      },
    ]);

    const [receiptDb]: Array<{ po_id: string | null }> = await dataSource.query(
      `SELECT po_id FROM stock_receipt WHERE id = $1`,
      [receipt.id],
    );
    expect(receiptDb?.po_id).toBeNull();

    const [txCount]: Array<{ n: string }> = await dataSource.query(
      `SELECT count(*) AS n FROM inventory_transaction WHERE reference_id = $1`,
      [receipt.id],
    );
    expect(Number(txCount?.n)).toBe(2);

    const [sodaRow]: Array<{ quantity_on_hand: string; average_cost: string | null }> = await dataSource.query(
      `SELECT quantity_on_hand, average_cost FROM inventory_item WHERE id = $1`,
      [sodaId],
    );
    expect(sodaRow).toEqual({ quantity_on_hand: '0.000', average_cost: null });

    const noSupplierRes = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: null, description: 'น้ำแข็ง 2 ถุง', qtyPurchaseUnits: null, lineTotal: '40.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    });
    expect(noSupplierRes.status).toBe(201);
    const noSupplier = noSupplierRes.body.data as ReceiptResponse;
    expect(noSupplier.supplierId).toBeNull();
    expect(noSupplier.supplierName).toBeNull();
  });

  it('AC 6: stores unpaid receipt with dueDate and paidAt null', async () => {
    const res = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: null, description: 'น้ำแข็ง', qtyPurchaseUnits: null, lineTotal: '40.00' }],
      paymentMethod: 'transfer',
      paid: false,
      dueDate: '2026-12-31',
      photoKey: null,
    });

    expect(res.status).toBe(201);
    const receipt = res.body.data as ReceiptResponse;
    expect(receipt.paid).toBe(false);
    expect(receipt.dueDate).toBe('2026-12-31');
    expect(receipt.paidAt).toBeNull();

    const [dbRow]: Array<{ paid: boolean; due_date: string | null; paid_at: Date | null }> = await dataSource.query(
      `SELECT paid, due_date::text AS due_date, paid_at FROM stock_receipt WHERE id = $1`,
      [receipt.id],
    );
    expect(dbRow).toEqual({ paid: false, due_date: '2026-12-31', paid_at: null });
  });

  it('AC 7: rejects all 12 validation rules (P-10 rules 1-12) with 400 VALIDATION_ERROR and writes nothing', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์');
    const po = await createOrder(supplierId, [
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
    ]);

    const [archivedSup]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO supplier (name, is_active) VALUES ('ผู้ขายปิด', FALSE) RETURNING id`,
    );
    const [archivedItem]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, auto_86_enabled, is_active)
       VALUES ('Archived Gin', 'A', 'ml', false, FALSE) RETURNING id`,
    );
    const [dustItem]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, auto_86_enabled, purchase_unit, units_per_purchase)
       VALUES ('Dust', 'B', 'piece', false, 'ซอง', 0.001) RETURNING id`,
    );
    const [giantItem]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, container_name, container_size, auto_86_enabled, purchase_unit, units_per_purchase)
       VALUES ('Giant', 'A', 'ml', 'ถัง', 1000, false, 'ตู้', 999999000) RETURNING id`,
    );
    assert(archivedSup && archivedItem && dustItem && giantItem, 'validation fixtures inserted');

    const baseCashBuy = {
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    };

    const tooManyLines = Array.from({ length: 101 }, (_, idx) => ({
      inventoryItemId: null,
      description: `Expense ${idx + 1}`,
      qtyPurchaseUnits: null,
      lineTotal: '1.00',
    }));

    const cases: Array<[string, Record<string, unknown>]> = [
      ['1 empty lines', { ...baseCashBuy, lines: [] }],
      ['1 101 lines', { ...baseCashBuy, lines: tooManyLines }],
      ['2 neither item nor desc', { ...baseCashBuy, lines: [{ inventoryItemId: null, description: null, qtyPurchaseUnits: null, lineTotal: '10.00' }] }],
      ['2 both item and desc', { ...baseCashBuy, lines: [{ inventoryItemId: limeId, description: 'Lime', qtyPurchaseUnits: '1', lineTotal: '10.00' }] }],
      ['3 item without qty', { ...baseCashBuy, lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: null, lineTotal: '10.00' }] }],
      ['3 zero qty', { ...baseCashBuy, lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '0', lineTotal: '10.00' }] }],
      ['3 >3 decimals qty', { ...baseCashBuy, lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1.2345', lineTotal: '10.00' }] }],
      ['4 lineTotal missing 2dp', { ...baseCashBuy, lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50' }] }],
      ['4 lineTotal negative', { ...baseCashBuy, lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '-1.00' }] }],
      [
        '5 duplicate item',
        {
          ...baseCashBuy,
          lines: [
            { inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' },
            { inventoryItemId: limeId, description: null, qtyPurchaseUnits: '2', lineTotal: '100.00' },
          ],
        },
      ],
      ['6 unknown item', { ...baseCashBuy, lines: [{ inventoryItemId: UNKNOWN, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }] }],
      ['6 archived item', { ...baseCashBuy, lines: [{ inventoryItemId: archivedItem.id, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }] }],
      ['7 po without poId', { ...baseCashBuy, source: 'po', poId: null, supplierId: null }],
      ['7 po with supplierId', { ...baseCashBuy, source: 'po', poId: po.id, supplierId }],
      ['7 cash_buy with poId', { ...baseCashBuy, source: 'cash_buy', poId: po.id }],
      ['8 po unknown poId', { ...baseCashBuy, source: 'po', poId: UNKNOWN, supplierId: null, lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '1', lineTotal: '100.00' }] }],
      ['8 po item not on PO', { ...baseCashBuy, source: 'po', poId: po.id, supplierId: null, lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }] }],
      ['8 po expense line', { ...baseCashBuy, source: 'po', poId: po.id, supplierId: null, lines: [{ inventoryItemId: null, description: 'น้ำแข็ง', qtyPurchaseUnits: null, lineTotal: '40.00' }] }],
      ['9 cash_buy unknown supplier', { ...baseCashBuy, supplierId: UNKNOWN }],
      ['9 cash_buy archived supplier', { ...baseCashBuy, supplierId: archivedSup.id }],
      ['10 unpaid without dueDate', { ...baseCashBuy, paid: false, dueDate: null }],
      ['10 paid with dueDate', { ...baseCashBuy, paid: true, dueDate: '2026-12-31' }],
      ['11 qty_base rounds to 0', { ...baseCashBuy, lines: [{ inventoryItemId: dustItem.id, description: null, qtyPurchaseUnits: '0.001', lineTotal: '10.00' }] }],
      ['12 qty_base overflow', { ...baseCashBuy, lines: [{ inventoryItemId: giantItem.id, description: null, qtyPurchaseUnits: '9999', lineTotal: '100.00' }] }],
      ['12 unit_cost_base overflow', { ...baseCashBuy, lines: [{ inventoryItemId: dustItem.id, description: null, qtyPurchaseUnits: '1', lineTotal: '100000.00' }] }],
      [
        '12 receipt total overflow',
        {
          ...baseCashBuy,
          lines: [
            { inventoryItemId: null, description: 'Big A', qtyPurchaseUnits: null, lineTotal: '6000000000.00' },
            { inventoryItemId: null, description: 'Big B', qtyPurchaseUnits: null, lineTotal: '6000000000.00' },
          ],
        },
      ],
    ];

    for (const [label, body] of cases) {
      const res = await postReceipt({ clientKey: randomUUID(), ...body });
      expect(res.status, label).toBe(400);
      expect(res.body.code, label).toBe('VALIDATION_ERROR');
    }

    const counts = await receiptAndLedgerCounts();
    expect(counts).toEqual({ receipts: 0, lines: 0, ledger: 0 });
    const [jb]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jb?.quantity_on_hand).toBe('700.000');
    const [poRow]: Array<{ status: string }> = await dataSource.query(
      `SELECT status FROM purchase_order WHERE id = $1`,
      [po.id],
    );
    expect(poRow?.status).toBe('draft');
  });

  it('AC 8: returns 409 PO_NOT_OPEN for received, closed_short, and cancelled POs and writes nothing', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์');
    const line = [{ inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' }];
    const receivedPo = await createOrder(supplierId, line);
    const closedShortPo = await createOrder(supplierId, line);
    const cancelledPo = await createOrder(supplierId, line);
    await dataSource.query(`UPDATE purchase_order SET status = 'received' WHERE id = $1`, [receivedPo.id]);
    await dataSource.query(`UPDATE purchase_order SET status = 'closed_short' WHERE id = $1`, [closedShortPo.id]);
    await request(app.getHttpServer()).post(`/api/purchasing/orders/${cancelledPo.id}/cancel`).set(auth()).expect(200);

    for (const po of [receivedPo, closedShortPo, cancelledPo]) {
      const res = await postReceipt({
        clientKey: randomUUID(),
        source: 'po',
        poId: po.id,
        supplierId: null,
        lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' }],
        paymentMethod: 'transfer',
        paid: true,
        dueDate: null,
        photoKey: null,
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('PO_NOT_OPEN');
    }

    expect(await receiptAndLedgerCounts()).toEqual({ receipts: 0, lines: 0, ledger: 0 });
  });

  it('AC 9(a)(b)(c): replays same clientKey sequentially and concurrently, and returns 409 IDEMPOTENCY_KEY_REUSED on mismatch', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์');
    const po1 = await createOrder(supplierId, [
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
    ]);
    const key1 = randomUUID();
    const body1 = {
      clientKey: key1,
      source: 'po',
      poId: po1.id,
      supplierId: null,
      lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' }],
      paymentMethod: 'transfer',
      paid: true,
      dueDate: null,
      photoKey: null,
    };

    // (a) Sequential replay
    const first = await postReceipt(body1);
    const second = await postReceipt(body1);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.data).toEqual(first.body.data);
    expect(await receiptAndLedgerCounts()).toEqual({ receipts: 1, lines: 1, ledger: 1 });

    // (b) Concurrent replay behind the PO lock
    const po2 = await createOrder(supplierId, [
      { inventoryItemId: limeId, qtyPurchaseUnits: '1', expectedUnitCost: '50.00' },
    ]);
    const key2 = randomUUID();
    const body2 = {
      clientKey: key2,
      source: 'po',
      poId: po2.id,
      supplierId: null,
      lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }],
      paymentMethod: 'transfer',
      paid: true,
      dueDate: null,
      photoKey: null,
    };
    const [raceA, raceB] = await Promise.all([postReceipt(body2), postReceipt(body2)]);
    expect(raceA.status).toBe(201);
    expect(raceB.status).toBe(201);
    expect(raceB.body.data).toEqual(raceA.body.data);
    expect(await receiptAndLedgerCounts()).toEqual({ receipts: 2, lines: 2, ledger: 2 });

    const [limeRow]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [limeId],
    );
    expect(limeRow?.quantity_on_hand).toBe('1000.000');

    // (c) Key reused with a different source
    const mismatch = await postReceipt({
      clientKey: key1,
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [{ inventoryItemId: limeId, description: null, qtyPurchaseUnits: '1', lineTotal: '50.00' }],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('AC 10: two different keys on the same PO → one 201 and one 409 PO_NOT_OPEN; PO + cash buy sharing Jim Beam ×10 → both 201 with no deadlock', async () => {
    const supplierId = await createSupplier('เจริญผล ลิคเคอร์');
    const poRace = await createOrder(supplierId, [
      { inventoryItemId: jimBeamId, qtyPurchaseUnits: '1', expectedUnitCost: '8520.00' },
    ]);

    const [resA, resB] = await Promise.all([
      postReceipt({
        clientKey: randomUUID(),
        source: 'po',
        poId: poRace.id,
        supplierId: null,
        lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '1', lineTotal: '8520.00' }],
        paymentMethod: 'transfer',
        paid: true,
        dueDate: null,
        photoKey: null,
      }),
      postReceipt({
        clientKey: randomUUID(),
        source: 'po',
        poId: poRace.id,
        supplierId: null,
        lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '1', lineTotal: '8520.00' }],
        paymentMethod: 'transfer',
        paid: true,
        dueDate: null,
        photoKey: null,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    const conflict = resA.status === 409 ? resA : resB;
    expect(conflict.body.code).toBe('PO_NOT_OPEN');
    expect(await receiptAndLedgerCounts()).toEqual({ receipts: 1, lines: 1, ledger: 1 });

    // Start = 700 + 8400 (from poRace) = 9100
    let expectedQty = 700 + 8400;
    for (let round = 0; round < 10; round += 1) {
      const po = await createOrder(supplierId, [
        { inventoryItemId: jimBeamId, qtyPurchaseUnits: '1', expectedUnitCost: '8520.00' },
      ]);
      const [poRes, cashRes] = await Promise.all([
        postReceipt({
          clientKey: randomUUID(),
          source: 'po',
          poId: po.id,
          supplierId: null,
          lines: [{ inventoryItemId: jimBeamId, description: null, qtyPurchaseUnits: '1', lineTotal: '8520.00' }],
          paymentMethod: 'transfer',
          paid: true,
          dueDate: null,
          photoKey: null,
        }),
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
      expect(poRes.status, `round ${round} PO`).toBe(201);
      expect(cashRes.status, `round ${round} cash`).toBe(201);
      expectedQty += 8400 + 8400;
    }

    const [jbRow]: Array<{ quantity_on_hand: string }> = await dataSource.query(
      `SELECT quantity_on_hand FROM inventory_item WHERE id = $1`,
      [jimBeamId],
    );
    expect(jbRow?.quantity_on_hand).toBe(`${expectedQty}.000`);
  });

  it('AC 11: lifts stock-driven 86 once back above 0 and clears open override without resolving its claim', async () => {
    await seedMenu(dataSource);
    const leo = await variantByName(dataSource, 'ลีโอขวด');
    const negroni = await variantByName(dataSource, 'เนโกรนี');

    await dataSource.query(
      `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)
       VALUES ($1, $2, '1.000')`,
      [leo.variantId, tonicId],
    );

    const [rumRow]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO inventory_item (name, category, unit, container_name, container_size, quantity_on_hand, auto_86_enabled)
       VALUES ('Rum', 'A', 'ml', 'ขวด', 700, 0, true)
       RETURNING id`,
    );
    assert(rumRow, 'Rum item inserted');
    await dataSource.query(
      `INSERT INTO stock_override (inventory_item_id, menu_item_id, staff_id, system_qty, status)
       VALUES ($1, $2, $3, '0.000', 'open')`,
      [rumRow.id, negroni.itemId, ownerId],
    );

    const beforeMenu = await request(app.getHttpServer()).get('/api/menu/items').set(auth()).expect(200);
    const leoBefore = (beforeMenu.body.data.items as MenuItemResponse[]).find((item) => item.name === 'ลีโอขวด');
    expect(leoBefore?.availableNow).toBe(false);
    expect(leoBefore?.unavailableReason).toBe('out_of_stock');

    const receiveRes = await postReceipt({
      clientKey: randomUUID(),
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [
        { inventoryItemId: tonicId, description: null, qtyPurchaseUnits: '6', lineTotal: '120.00' },
        { inventoryItemId: rumRow.id, description: null, qtyPurchaseUnits: '1', lineTotal: '800.00' },
      ],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    });
    expect(receiveRes.status).toBe(201);

    const afterMenu = await request(app.getHttpServer()).get('/api/menu/items').set(auth()).expect(200);
    const leoAfter = (afterMenu.body.data.items as MenuItemResponse[]).find((item) => item.name === 'ลีโอขวด');
    expect(leoAfter?.availableNow).toBe(true);
    expect(leoAfter?.unavailableReason).toBeNull();
    expect(leoAfter?.variants.every((variant) => !variant.blockedBy || variant.blockedBy.length === 0)).toBe(true);

    const [overrideRow]: Array<{ status: string; cleared_at: Date | null }> = await dataSource.query(
      `SELECT status, cleared_at FROM stock_override WHERE inventory_item_id = $1`,
      [rumRow.id],
    );
    expect(overrideRow?.status).toBe('open');
    expect(overrideRow?.cleared_at).not.toBeNull();
  });

  it('AC 13: forbids Staff on both receipt routes when an Owner exists', async () => {
    const staffId = await insertStaff(dataSource, 'Staff S', 'พนักงาน');
    const staffToken = (await staffSession(app, staffId)).accessToken;

    const createRes = await request(app.getHttpServer())
      .post('/api/purchasing/receipts')
      .set({ Authorization: `Bearer ${staffToken}` })
      .send({
        clientKey: randomUUID(),
        source: 'cash_buy',
        poId: null,
        supplierId: null,
        lines: [{ inventoryItemId: null, description: 'น้ำแข็ง', qtyPurchaseUnits: null, lineTotal: '40.00' }],
        paymentMethod: 'cash',
        paid: true,
        dueDate: null,
        photoKey: null,
      });
    expect(createRes.status).toBe(403);
    expect(createRes.body.code).toBe('FORBIDDEN');

    const uploadRes = await request(app.getHttpServer())
      .post('/api/purchasing/receipts/image-upload-url')
      .set({ Authorization: `Bearer ${staffToken}` })
      .send({ contentType: 'image/jpeg' });
    expect(uploadRes.status).toBe(403);
    expect(uploadRes.body.code).toBe('FORBIDDEN');
  });

  function auth(): { Authorization: string } {
    return { Authorization: `Bearer ${accessToken}` };
  }

  function postReceipt(body: Record<string, unknown>): request.Test {
    return request(app.getHttpServer()).post('/api/purchasing/receipts').set(auth()).send(body);
  }

  async function createSupplier(name: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/purchasing/suppliers')
      .set(auth())
      .send({ name, contactName: null, phone: null, lineId: null, creditDays: 30, note: null });
    expect(res.status).toBe(201);
    return res.body.data.id as string;
  }

  async function createOrder(
    supplierId: string,
    lines: Array<{ inventoryItemId: string; qtyPurchaseUnits: string; expectedUnitCost: string | null }>,
  ): Promise<{ id: string; poNo: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/purchasing/orders')
      .set(auth())
      .send({ supplierId, note: null, lines });
    expect(res.status).toBe(201);
    return res.body.data as { id: string; poNo: string };
  }

  async function receiptAndLedgerCounts(): Promise<{ receipts: number; lines: number; ledger: number }> {
    const [r]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM stock_receipt`);
    const [l]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM stock_receipt_line`);
    const [t]: Array<{ n: string }> = await dataSource.query(`SELECT COUNT(*) AS n FROM inventory_transaction`);
    return { receipts: Number(r?.n), lines: Number(l?.n), ledger: Number(t?.n) };
  }
});
