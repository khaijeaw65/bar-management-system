import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import {
  IReorderQuery,
  type IReorderCandidate,
  type IReorderLineState,
} from '../../domain/ports/reorder.query.port.js';
import {
  LOCK_REORDER_ITEMS_SQL,
  LOCK_REORDER_PO_SQL,
  LOCK_REORDER_SUPPLIERS_SQL,
  REORDER_LIST_SQL,
  type ILockedReorderItemRow,
  type ILockedSupplierRow,
  type IReorderRawRow,
} from './reorder.sql.js';

@Injectable()
export class ReorderTypeormQuery implements IReorderQuery {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async list(): Promise<IReorderCandidate[]> {
    const rows: IReorderRawRow[] = await this.txHost.tx.query(REORDER_LIST_SQL);
    return rows.map((row) => this.toCandidate(row));
  }

  public async lockReorderPo(): Promise<void> {
    await this.txHost.tx.query(LOCK_REORDER_PO_SQL);
  }

  public async readLineStates(itemIds: readonly string[]): Promise<IReorderLineState[]> {
    if (itemIds.length === 0) return [];
    const items: ILockedReorderItemRow[] = await this.txHost.tx.query(LOCK_REORDER_ITEMS_SQL, [[...itemIds]]);
    const suppliersById = await this.lockReferencedSuppliers(items);
    return items.map((item) => this.toLineState(item, suppliersById));
  }

  private async lockReferencedSuppliers(
    items: readonly ILockedReorderItemRow[],
  ): Promise<Map<string, ILockedSupplierRow>> {
    const supplierIds = [
      ...new Set(items.flatMap((item) => (item.defaultSupplierId !== null ? [item.defaultSupplierId] : []))),
    ];
    if (supplierIds.length === 0) return new Map();
    const suppliers: ILockedSupplierRow[] = await this.txHost.tx.query(LOCK_REORDER_SUPPLIERS_SQL, [supplierIds]);
    return new Map(suppliers.map((supplier) => [supplier.id, supplier]));
  }

  private toLineState(
    item: ILockedReorderItemRow,
    suppliersById: ReadonlyMap<string, ILockedSupplierRow>,
  ): IReorderLineState {
    const supplier = item.defaultSupplierId ? suppliersById.get(item.defaultSupplierId) : undefined;
    return {
      inventoryItemId: item.inventoryItemId,
      isActive: item.isActive,
      defaultSupplierId: item.defaultSupplierId,
      defaultSupplierName: supplier ? supplier.name : null,
      defaultSupplierActive: supplier ? supplier.isActive : false,
      hasOpenPo: item.hasOpenPo,
    };
  }

  private toCandidate(row: IReorderRawRow): IReorderCandidate {
    return {
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      category: row.category,
      unit: row.unit,
      containerName: row.containerName,
      containerSize: row.containerSize,
      purchaseUnit: row.purchaseUnit,
      unitsPerPurchase: row.unitsPerPurchase,
      quantityOnHand: row.quantityOnHand,
      lowStockThreshold: row.lowStockThreshold,
      averageCost: row.averageCost,
      defaultSupplierId: row.defaultSupplierId,
      defaultSupplierName: row.defaultSupplierName,
      defaultSupplierActive: row.defaultSupplierActive,
      request: this.toRequest(row),
    };
  }

  private toRequest(row: IReorderRawRow): IReorderCandidate['request'] {
    if (row.requestedAt === null) return null;
    return {
      requestedAt: row.requestedAt instanceof Date ? row.requestedAt : new Date(row.requestedAt),
      requestedByName: row.requestedByName,
      note: row.requestNote,
    };
  }
}
