import { Logger } from '@nestjs/common';
import type { PurchaseOrderListQuery, PurchaseOrderStatus } from '@bar/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import { IPurchaseOrderQuery } from '../domain/ports/purchase-order.query.port.js';
import { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import { InvalidPoCursorError } from '../domain/purchase-order.errors.js';
import type {
  IPoItemInfo,
  IPurchaseOrderLineRecord,
  IPurchaseOrderPage,
  IPurchaseOrderRecord,
  IPurchaseOrderSaveFields,
  IPurchaseOrderStatusCounts,
  IPurchaseOrderWithLines,
  ISupplier,
  ISupplierFields,
} from '../domain/purchasing.types.js';
import type { PoMessageContextService } from './po-message-context.service.js';
import { PurchaseOrderService } from './purchase-order.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return {
    ...actual,
    Transactional: () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) => descriptor,
  };
});

const SUP_1 = '11111111-1111-4111-8111-111111111111';
const SUP_ARCHIVED = '11111111-1111-4111-8111-111111111112';
const ITEM_SODA = '22222222-2222-4222-8222-222222222221';
const ITEM_BEAM = '22222222-2222-4222-8222-222222222222';
const ITEM_ARCHIVED = '22222222-2222-4222-8222-222222222223';
const NOW = new Date('2026-12-11T08:00:00.000Z');

class MemorySupplierRepo extends ISupplierRepository {
  public readonly rows = new Map<string, ISupplier>([
    [
      SUP_1,
      {
        id: SUP_1,
        name: 'เจริญผล ลิคเคอร์',
        contactName: 'เอ็ม',
        phone: null,
        lineId: null,
        creditDays: 30,
        note: null,
        isActive: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    [
      SUP_ARCHIVED,
      {
        id: SUP_ARCHIVED,
        name: 'ร้านปิด',
        contactName: null,
        phone: null,
        lineId: null,
        creditDays: 0,
        note: null,
        isActive: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  ]);

  public async insert(_fields: ISupplierFields): Promise<ISupplier> {
    throw new Error('unused');
  }
  public async findById(id: string): Promise<ISupplier | null> {
    return this.rows.get(id) ?? null;
  }
  public async findByIds(ids: readonly string[]): Promise<ISupplier[]> {
    return ids.flatMap((id) => {
      const row = this.rows.get(id);
      return row ? [row] : [];
    });
  }
  public async lockById(id: string): Promise<ISupplier | null> {
    return this.rows.get(id) ?? null;
  }
  public async update(): Promise<ISupplier> {
    throw new Error('unused');
  }
  public async archive(): Promise<ISupplier> {
    throw new Error('unused');
  }
  public async listActive(): Promise<ISupplier[]> {
    return [...this.rows.values()].filter((s) => s.isActive);
  }
}

class MemoryItemReader extends IPoItemReader {
  public readonly items = new Map<string, IPoItemInfo>([
    [
      ITEM_SODA,
      {
        id: ITEM_SODA,
        name: 'Soda',
        unit: 'piece',
        containerName: null,
        containerSize: null,
        purchaseUnit: null,
        unitsPerPurchase: null,
        category: 'C',
        isActive: true,
      },
    ],
    [
      ITEM_BEAM,
      {
        id: ITEM_BEAM,
        name: 'Jim Beam',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700.000',
        purchaseUnit: 'ลัง',
        unitsPerPurchase: '8400.000',
        category: 'A',
        isActive: true,
      },
    ],
    [
      ITEM_ARCHIVED,
      {
        id: ITEM_ARCHIVED,
        name: 'Old Gin',
        unit: 'ml',
        containerName: null,
        containerSize: null,
        purchaseUnit: null,
        unitsPerPurchase: null,
        category: 'A',
        isActive: false,
      },
    ],
  ]);

  public async findByIds(ids: readonly string[]): Promise<IPoItemInfo[]> {
    return ids.flatMap((id) => {
      const row = this.items.get(id);
      return row ? [row] : [];
    });
  }
}

class MemoryPoStore extends IPurchaseOrderRepository {
  public readonly orders = new Map<string, IPurchaseOrderRecord>();
  public readonly lines = new Map<string, IPurchaseOrderLineRecord[]>();
  private seq = 1;
  private idSeq = 1;

  public async nextPoNumber(): Promise<string> {
    return `PO-${String(this.seq++).padStart(4, '0')}`;
  }

  public async insert(poNo: string, input: IPurchaseOrderSaveFields): Promise<IPurchaseOrderWithLines> {
    const id = `po-${this.idSeq++}`;
    const order: IPurchaseOrderRecord = {
      id,
      poNo,
      supplierId: input.supplierId,
      status: 'draft',
      sentAt: null,
      note: input.note,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const storedLines = this.makeLines(id, input);
    this.orders.set(id, order);
    this.lines.set(id, storedLines);
    return { order, lines: storedLines };
  }

  public async lockById(id: string): Promise<IPurchaseOrderRecord | null> {
    return this.orders.get(id) ?? null;
  }

  public async findLines(poId: string): Promise<IPurchaseOrderLineRecord[]> {
    return [...(this.lines.get(poId) ?? [])];
  }

  public async replaceAndSave(id: string, input: IPurchaseOrderSaveFields): Promise<IPurchaseOrderWithLines> {
    const current = this.orders.get(id)!;
    const updated: IPurchaseOrderRecord = { ...current, supplierId: input.supplierId, note: input.note };
    const storedLines = this.makeLines(id, input);
    this.orders.set(id, updated);
    this.lines.set(id, storedLines);
    return { order: updated, lines: storedLines };
  }

  public async saveStatus(id: string, status: PurchaseOrderStatus, sentAt: Date | null): Promise<IPurchaseOrderRecord> {
    const current = this.orders.get(id)!;
    const updated: IPurchaseOrderRecord = { ...current, status, sentAt };
    this.orders.set(id, updated);
    return updated;
  }

  private makeLines(poId: string, input: IPurchaseOrderSaveFields): IPurchaseOrderLineRecord[] {
    return input.lines.map((line, index) => ({
      id: `${poId}-line-${index + 1}`,
      poId,
      lineNo: index + 1,
      inventoryItemId: line.inventoryItemId,
      qtyPurchaseUnits: Number(line.qtyPurchaseUnits).toFixed(3),
      expectedUnitCost: line.expectedUnitCost,
    }));
  }
}

class MemoryPoQuery extends IPurchaseOrderQuery {
  public constructor(private readonly store: MemoryPoStore) {
    super();
  }

  public async listPage(query: PurchaseOrderListQuery): Promise<IPurchaseOrderPage> {
    if (query.cursor && !this.store.orders.has(query.cursor)) throw new InvalidPoCursorError();
    const filtered = [...this.store.orders.values()].filter((o) => !query.status || o.status === query.status);
    return { rows: filtered.slice(0, query.limit), hasMore: filtered.length > query.limit };
  }

  public async findLinesByPoIds(poIds: readonly string[]): Promise<IPurchaseOrderLineRecord[]> {
    return poIds.flatMap((id) => this.store.lines.get(id) ?? []);
  }

  public async countByStatus(): Promise<IPurchaseOrderStatusCounts> {
    const counts: IPurchaseOrderStatusCounts = { all: 0, draft: 0, sent: 0, received: 0, closed_short: 0, cancelled: 0 };
    for (const order of this.store.orders.values()) {
      counts[order.status] += 1;
      counts.all += 1;
    }
    return counts;
  }
}

describe('PurchaseOrderService', () => {
  let store: MemoryPoStore;
  let service: PurchaseOrderService;

  beforeEach(() => {
    vi.restoreAllMocks();
    store = new MemoryPoStore();
    const messageContext = {
      load: vi.fn().mockResolvedValue({ venueName: 'เดอะ ลอฟท์ บาร์', senderDisplayName: 'Beam' }),
    } as unknown as PoMessageContextService;
    service = new PurchaseOrderService(
      store,
      new MemoryPoQuery(store),
      new MemoryItemReader(),
      new MemorySupplierRepo(),
      messageContext,
    );
  });

  it('creates draft PO with computed lineTotal and expectedTotal', async () => {
    const created = await service.create({
      supplierId: SUP_1,
      note: null,
      lines: [
        { inventoryItemId: ITEM_SODA, qtyPurchaseUnits: '24', expectedUnitCost: null },
        { inventoryItemId: ITEM_BEAM, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' },
      ],
    });
    expect(created.poNo).toBe('PO-0001');
    expect(created.status).toBe('draft');
    expect(created.expectedTotal).toBe('17040.00');
    expect(created.lines.map((l) => l.lineTotal)).toEqual([null, '17040.00']);
  });

  it('throws 400 VALIDATION_ERROR for unknown/archived supplier or item (P-6 cases 6-7)', async () => {
    await expect(
      service.create({
        supplierId: SUP_ARCHIVED,
        note: null,
        lines: [{ inventoryItemId: ITEM_SODA, qtyPurchaseUnits: '1', expectedUnitCost: null }],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await expect(
      service.create({
        supplierId: SUP_1,
        note: null,
        lines: [{ inventoryItemId: ITEM_ARCHIVED, qtyPurchaseUnits: '1', expectedUnitCost: null }],
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
  });

  it('logs po.sent with exact { poId, supplierId } only on draft -> sent, repeats idempotently, and refuses closed POs', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const created = await service.create({
      supplierId: SUP_1,
      note: 'ส่งด่วน',
      lines: [{ inventoryItemId: ITEM_SODA, qtyPurchaseUnits: '24', expectedUnitCost: null }],
    });

    const first = await service.send(created.id);
    expect(first.order.status).toBe('sent');
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy.mock.calls[0]?.[0]).toBe(
      `po.sent ${JSON.stringify({ poId: created.id, supplierId: SUP_1 })}`,
    );

    const second = await service.send(created.id);
    expect(second.message).toBe(first.message);
    expect(logSpy).toHaveBeenCalledTimes(1);

    await service.cancel(created.id);
    await expect(service.send(created.id)).rejects.toMatchObject({ code: 'PO_NOT_OPEN', status: 409 });
    await expect(service.unsend(created.id)).rejects.toMatchObject({ code: 'PO_NOT_OPEN', status: 409 });
    await expect(service.cancel(created.id)).rejects.toMatchObject({ code: 'PO_NOT_OPEN', status: 409 });
  });

  it('updates draft and sent POs while preserving status and sentAt', async () => {
    const created = await service.create({
      supplierId: SUP_1,
      note: null,
      lines: [{ inventoryItemId: ITEM_SODA, qtyPurchaseUnits: '24', expectedUnitCost: null }],
    });
    const sent = await service.send(created.id);
    const updated = await service.update(created.id, {
      supplierId: SUP_1,
      note: 'แก้จำนวน',
      lines: [{ inventoryItemId: ITEM_BEAM, qtyPurchaseUnits: '1', expectedUnitCost: '8520.00' }],
    });
    expect(updated.status).toBe('sent');
    expect(updated.sentAt).toEqual(sent.order.sentAt);
    expect(updated.lines).toHaveLength(1);
    expect(updated.expectedTotal).toBe('8520.00');
  });

  it('translates InvalidPoCursorError to 400 VALIDATION_ERROR', async () => {
    await expect(service.list({ limit: 50, cursor: 'missing-cursor' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
  });
});
