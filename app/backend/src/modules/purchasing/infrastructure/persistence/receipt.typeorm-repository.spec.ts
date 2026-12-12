import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { EntityManager, QueryFailedError } from 'typeorm';
import { ReceiptKeyTakenError } from '../../domain/receipt.errors.js';
import type { IReceiptInsertInput } from '../../domain/receipt.types.js';
import { RECEIPT_CLIENT_KEY_INDEX, type IReceiptHeaderRow } from './receipt.sql.js';
import { ReceiptTypeormRepository } from './receipt.typeorm-repository.js';
import { StockReceiptLineEntity } from './stock-receipt-line.entity.js';
import { StockReceiptEntity } from './stock-receipt.entity.js';

const RECEIPT_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_KEY = '22222222-2222-4222-8222-222222222222';
const PO_ID = '33333333-3333-4333-8333-333333333333';
const SUPPLIER_ID = '44444444-4444-4444-8444-444444444444';
const ITEM_ID = '55555555-5555-4555-8555-555555555555';

function makeInsertInput(): IReceiptInsertInput {
  return {
    id: RECEIPT_ID,
    clientKey: CLIENT_KEY,
    source: 'po',
    poId: PO_ID,
    supplierId: SUPPLIER_ID,
    receivedAt: new Date('2026-12-11T14:00:00.000Z'),
    total: '17040.00',
    paymentMethod: 'transfer',
    paid: false,
    dueDate: '2026-12-31',
    paidAt: null,
    photoKey: null,
    lines: [
      {
        inventoryItemId: ITEM_ID,
        description: 'Jim Beam',
        qtyPurchaseUnits: '2.000',
        qtyBaseUnits: '16800.000',
        lineTotal: '17040.00',
        unitCostBase: '1.0143',
        isExpense: false,
        overOrdered: false,
      },
    ],
  };
}

function makeTxHost(
  getRepository: (entity: unknown) => object,
  queryResult: readonly IReceiptHeaderRow[] = [],
): TransactionHost<TransactionalAdapterTypeOrm> {
  const manager: EntityManager = Object.assign(Object.create(EntityManager.prototype), {
    getRepository,
    query: async () => [...queryResult],
  });
  const host: TransactionHost<TransactionalAdapterTypeOrm> = Object.create(TransactionHost.prototype);
  Object.defineProperty(host, 'tx', { value: manager });
  return host;
}

describe('ReceiptTypeormRepository', () => {
  it('maps 23505 on stock_receipt_client_key_key to ReceiptKeyTakenError without inserting lines', async () => {
    const savedLines: StockReceiptLineEntity[] = [];
    const receiptRepo = {
      create: (data: Partial<StockReceiptEntity>) => Object.assign(new StockReceiptEntity(), data),
      save: async () => {
        throw new QueryFailedError(
          'INSERT',
          [],
          Object.assign(new Error('dup'), { code: '23505', constraint: RECEIPT_CLIENT_KEY_INDEX }),
        );
      },
    };
    const lineRepo = {
      create: (data: Partial<StockReceiptLineEntity>) => Object.assign(new StockReceiptLineEntity(), data),
      save: async (rows: StockReceiptLineEntity[]) => {
        savedLines.push(...rows);
        return rows;
      },
    };
    const txHost = makeTxHost((entity) => (entity === StockReceiptEntity ? receiptRepo : lineRepo));

    const repo = new ReceiptTypeormRepository(txHost);
    await expect(repo.insert(makeInsertInput())).rejects.toThrow(ReceiptKeyTakenError);
    expect(savedLines).toEqual([]);
  });

  it('inserts header with app-made id and lines numbered 1..n', async () => {
    const savedHeaders: StockReceiptEntity[] = [];
    const savedLines: StockReceiptLineEntity[] = [];
    const receiptRepo = {
      create: (data: Partial<StockReceiptEntity>) => Object.assign(new StockReceiptEntity(), data),
      save: async (row: StockReceiptEntity) => {
        savedHeaders.push(row);
        return row;
      },
    };
    const lineRepo = {
      create: (data: Partial<StockReceiptLineEntity>) => Object.assign(new StockReceiptLineEntity(), data),
      save: async (rows: StockReceiptLineEntity[]) => {
        savedLines.push(...rows);
        return rows;
      },
    };
    const txHost = makeTxHost((entity) => (entity === StockReceiptEntity ? receiptRepo : lineRepo));

    const repo = new ReceiptTypeormRepository(txHost);
    await repo.insert(makeInsertInput());
    expect(savedHeaders).toHaveLength(1);
    expect(savedHeaders[0]?.id).toBe(RECEIPT_ID);
    expect(savedLines).toMatchObject([{ receiptId: RECEIPT_ID, lineNo: 1, description: 'Jim Beam' }]);
  });

  it('findById maps joined PO and supplier fields with lines in lineNo order', async () => {
    const headerRow: IReceiptHeaderRow = {
      id: RECEIPT_ID,
      clientKey: CLIENT_KEY,
      source: 'po',
      poId: PO_ID,
      poNo: 'PO-0001',
      poStatus: 'received',
      supplierId: SUPPLIER_ID,
      supplierName: 'เจริญผล',
      receivedAt: '2026-12-11T14:00:00.000Z',
      total: '17040.00',
      paymentMethod: 'transfer',
      paid: false,
      dueDate: '2026-12-31',
      paidAt: null,
      cancelledAt: null,
      photoKey: null,
      createdAt: '2026-12-11T14:00:00.000Z',
    };
    const lineRow = Object.assign(new StockReceiptLineEntity(), {
      id: '66666666-6666-4666-8666-666666666666',
      receiptId: RECEIPT_ID,
      lineNo: 1,
      inventoryItemId: ITEM_ID,
      description: 'Jim Beam',
      qtyPurchaseUnits: '2.000',
      qtyBaseUnits: '16800.000',
      lineTotal: '17040.00',
      unitCostBase: '1.0143',
      isExpense: false,
      overOrdered: false,
    });
    const txHost = makeTxHost(() => ({ find: async () => [lineRow] }), [headerRow]);

    const repo = new ReceiptTypeormRepository(txHost);
    const view = await repo.findById(RECEIPT_ID);
    expect(view?.po).toEqual({ id: PO_ID, poNo: 'PO-0001', status: 'received' });
    expect(view?.supplierName).toBe('เจริญผล');
    expect(view?.cancelledAt).toBeNull();
    expect(view?.lines).toHaveLength(1);
  });

  it('lockById uses pessimistic_write without joins and maps header state', async () => {
    const entity = Object.assign(new StockReceiptEntity(), {
      id: RECEIPT_ID,
      poId: PO_ID,
      paid: false,
      paidAt: null,
      cancelledAt: null,
    });
    let seenArgs: unknown = null;
    const txHost = makeTxHost(() => ({
      findOne: async (args: unknown) => {
        seenArgs = args;
        return entity;
      },
    }));

    const repo = new ReceiptTypeormRepository(txHost);
    const locked = await repo.lockById(RECEIPT_ID);
    expect(seenArgs).toEqual({ where: { id: RECEIPT_ID }, lock: { mode: 'pessimistic_write' } });
    expect(locked).toEqual({ id: RECEIPT_ID, poId: PO_ID, paid: false, paidAt: null, cancelledAt: null });
  });

  it('savePaid and saveCancelled mutate audited entities via findOneOrFail + save (NEST-50)', async () => {
    const entity = Object.assign(new StockReceiptEntity(), {
      id: RECEIPT_ID,
      paid: false,
      paidAt: null,
      cancelledAt: null,
      cancelledBy: null,
    });
    const saved: StockReceiptEntity[] = [];
    const txHost = makeTxHost(() => ({
      findOneOrFail: async () => entity,
      save: async (row: StockReceiptEntity) => {
        saved.push(row);
        return row;
      },
    }));

    const repo = new ReceiptTypeormRepository(txHost);
    const paidAt = new Date('2026-12-11T15:00:00.000Z');
    await repo.savePaid(RECEIPT_ID, paidAt);
    expect(saved[0]).toMatchObject({ id: RECEIPT_ID, paid: true, paidAt });

    const cancelledAt = new Date('2026-12-11T16:00:00.000Z');
    await repo.saveCancelled(RECEIPT_ID, cancelledAt, SUPPLIER_ID);
    expect(saved[1]).toMatchObject({ id: RECEIPT_ID, cancelledAt, cancelledBy: SUPPLIER_ID });
  });

  it('hasLaterActiveFor short-circuits empty itemIds and reads blocked boolean from SQL', async () => {
    const emptyHost = makeTxHost(() => ({}));
    const emptyRepo = new ReceiptTypeormRepository(emptyHost);
    expect(await emptyRepo.hasLaterActiveFor(RECEIPT_ID, [])).toBe(false);

    const manager: EntityManager = Object.assign(Object.create(EntityManager.prototype), {
      getRepository: () => ({}),
      query: async () => [{ blocked: true }],
    });
    const host: TransactionHost<TransactionalAdapterTypeOrm> = Object.create(TransactionHost.prototype);
    Object.defineProperty(host, 'tx', { value: manager });
    const repo = new ReceiptTypeormRepository(host);
    expect(await repo.hasLaterActiveFor(RECEIPT_ID, [ITEM_ID])).toBe(true);
  });
});
