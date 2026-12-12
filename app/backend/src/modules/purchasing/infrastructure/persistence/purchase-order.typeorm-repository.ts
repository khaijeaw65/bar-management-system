import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { PurchaseOrderStatus } from '@bar/contracts';
import type { Repository } from 'typeorm';
import { formatPoNo } from '../../domain/po-number.js';
import { IPurchaseOrderRepository } from '../../domain/ports/purchase-order.repository.port.js';
import type {
  IPurchaseOrderLineInput,
  IPurchaseOrderLineRecord,
  IPurchaseOrderRecord,
  IPurchaseOrderSaveFields,
  IPurchaseOrderWithLines,
} from '../../domain/purchasing.types.js';
import { PurchaseOrderLineEntity } from './purchase-order-line.entity.js';
import { PurchaseOrderEntity } from './purchase-order.entity.js';

@Injectable()
export class PurchaseOrderTypeormRepository implements IPurchaseOrderRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async nextPoNumber(): Promise<string> {
    const rows: Array<{ n: string }> = await this.txHost.tx.query(`SELECT nextval('purchase_order_no_seq') AS n`);
    const next = rows[0]?.n;
    if (!next) throw new Error('purchase_order_no_seq returned no value');
    return formatPoNo(next);
  }

  public async insert(poNo: string, input: IPurchaseOrderSaveFields): Promise<IPurchaseOrderWithLines> {
    const row = this.orders().create({
      poNo,
      supplierId: input.supplierId,
      status: 'draft',
      sentAt: null,
      note: input.note,
    });
    const saved = await this.orders().save(row);
    await this.insertLines(saved.id, input.lines);
    return await this.rereadWithLines(saved.id);
  }

  public async lockById(id: string): Promise<IPurchaseOrderRecord | null> {
    // Lock the purchase_order row only; Postgres rejects FOR UPDATE with joins (P-8).
    const row = await this.orders().findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    return row ? this.toOrderRecord(row) : null;
  }

  public async findLines(poId: string): Promise<IPurchaseOrderLineRecord[]> {
    const rows = await this.lines().find({ where: { poId }, order: { lineNo: 'ASC' } });
    return rows.map((row) => this.toLineRecord(row));
  }

  public async replaceAndSave(id: string, input: IPurchaseOrderSaveFields): Promise<IPurchaseOrderWithLines> {
    const row = await this.orders().findOneOrFail({ where: { id } });
    row.supplierId = input.supplierId;
    row.note = input.note;
    await this.orders().save(row);
    await this.lines().delete({ poId: id });
    await this.insertLines(id, input.lines);
    return await this.rereadWithLines(id);
  }

  public async saveStatus(
    id: string,
    status: PurchaseOrderStatus,
    sentAt: Date | null,
  ): Promise<IPurchaseOrderRecord> {
    const row = await this.orders().findOneOrFail({ where: { id } });
    row.status = status;
    row.sentAt = sentAt;
    await this.orders().save(row);
    return this.toOrderRecord(await this.orders().findOneOrFail({ where: { id } }));
  }

  private orders(): Repository<PurchaseOrderEntity> {
    return this.txHost.tx.getRepository(PurchaseOrderEntity);
  }

  private lines(): Repository<PurchaseOrderLineEntity> {
    return this.txHost.tx.getRepository(PurchaseOrderLineEntity);
  }

  private async insertLines(poId: string, items: readonly IPurchaseOrderLineInput[]): Promise<void> {
    const entities = items.map((item, index) =>
      this.lines().create({
        poId,
        lineNo: index + 1,
        inventoryItemId: item.inventoryItemId,
        qtyPurchaseUnits: item.qtyPurchaseUnits,
        expectedUnitCost: item.expectedUnitCost,
      }),
    );
    await this.lines().save(entities);
  }

  private async rereadWithLines(id: string): Promise<IPurchaseOrderWithLines> {
    const order = await this.orders().findOneOrFail({ where: { id } });
    const lineRows = await this.lines().find({ where: { poId: id }, order: { lineNo: 'ASC' } });
    return {
      order: this.toOrderRecord(order),
      lines: lineRows.map((line) => this.toLineRecord(line)),
    };
  }

  private toOrderRecord(row: PurchaseOrderEntity): IPurchaseOrderRecord {
    return {
      id: row.id,
      poNo: row.poNo,
      supplierId: row.supplierId,
      status: row.status,
      sentAt: row.sentAt,
      note: row.note,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private toLineRecord(row: PurchaseOrderLineEntity): IPurchaseOrderLineRecord {
    return {
      id: row.id,
      poId: row.poId,
      lineNo: row.lineNo,
      inventoryItemId: row.inventoryItemId,
      qtyPurchaseUnits: row.qtyPurchaseUnits,
      expectedUnitCost: row.expectedUnitCost,
    };
  }
}
