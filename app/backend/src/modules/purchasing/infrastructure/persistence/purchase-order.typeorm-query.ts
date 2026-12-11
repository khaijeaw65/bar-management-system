import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { PurchaseOrderListQuery, PurchaseOrderStatus } from '@bar/contracts';
import { In, type Repository } from 'typeorm';
import { IPurchaseOrderQuery } from '../../domain/ports/purchase-order.query.port.js';
import { InvalidPoCursorError } from '../../domain/purchase-order.errors.js';
import type {
  IPurchaseOrderLineRecord,
  IPurchaseOrderPage,
  IPurchaseOrderRecord,
  IPurchaseOrderStatusCounts,
} from '../../domain/purchasing.types.js';
import { PurchaseOrderLineEntity } from './purchase-order-line.entity.js';
import { PurchaseOrderEntity } from './purchase-order.entity.js';

@Injectable()
export class PurchaseOrderTypeormQuery implements IPurchaseOrderQuery {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async listPage(query: PurchaseOrderListQuery): Promise<IPurchaseOrderPage> {
    if (query.cursor) {
      await this.verifyCursorExists(query.cursor);
    }
    const builder = this.orders().createQueryBuilder('po');
    if (query.status) {
      builder.andWhere('po.status = :status', { status: query.status });
    }
    if (query.cursor) {
      builder.andWhere(
        '(po.created_at, po.id) < (SELECT sub.created_at, sub.id FROM purchase_order sub WHERE sub.id = :cursor)',
        { cursor: query.cursor },
      );
    }
    const rows = await builder
      .orderBy('po.created_at', 'DESC')
      .addOrderBy('po.id', 'DESC')
      .take(query.limit + 1)
      .getMany();
    return {
      rows: rows.slice(0, query.limit).map((row) => this.toOrderRecord(row)),
      hasMore: rows.length > query.limit,
    };
  }

  public async findLinesByPoIds(poIds: readonly string[]): Promise<IPurchaseOrderLineRecord[]> {
    if (poIds.length === 0) return [];
    const rows = await this.lines().find({
      where: { poId: In([...poIds]) },
      order: { poId: 'ASC', lineNo: 'ASC' },
    });
    return rows.map((row) => this.toLineRecord(row));
  }

  public async countByStatus(): Promise<IPurchaseOrderStatusCounts> {
    const rows: Array<{ status: PurchaseOrderStatus; count: number }> = await this.txHost.tx.query(
      `SELECT status, COUNT(*)::int AS count FROM purchase_order GROUP BY status`,
    );
    const counts: IPurchaseOrderStatusCounts = {
      all: 0,
      draft: 0,
      sent: 0,
      received: 0,
      closed_short: 0,
      cancelled: 0,
    };
    for (const row of rows) {
      counts[row.status] = row.count;
      counts.all += row.count;
    }
    return counts;
  }

  private async verifyCursorExists(cursorId: string): Promise<void> {
    const exists = await this.orders().exists({ where: { id: cursorId } });
    if (!exists) throw new InvalidPoCursorError();
  }

  private orders(): Repository<PurchaseOrderEntity> {
    return this.txHost.tx.getRepository(PurchaseOrderEntity);
  }

  private lines(): Repository<PurchaseOrderLineEntity> {
    return this.txHost.tx.getRepository(PurchaseOrderLineEntity);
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
