import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { IPoItemReader } from '../../domain/ports/po-item.reader.port.js';
import type { IPoItemInfo } from '../../domain/purchasing.types.js';
import { PO_ITEM_BY_IDS_SQL, type IPoItemRow } from './po-item.sql.js';

@Injectable()
export class PoItemTypeormReader implements IPoItemReader {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async findByIds(ids: readonly string[]): Promise<IPoItemInfo[]> {
    if (ids.length === 0) return [];
    const rows: IPoItemRow[] = await this.txHost.tx.query(PO_ITEM_BY_IDS_SQL, [[...ids]]);
    return rows.map((row) => this.toItemInfo(row));
  }

  private toItemInfo(row: IPoItemRow): IPoItemInfo {
    return {
      id: row.id,
      name: row.name,
      unit: row.unit,
      containerName: row.container_name,
      containerSize: row.container_size,
      purchaseUnit: row.purchase_unit,
      unitsPerPurchase: row.units_per_purchase,
      category: row.category,
      isActive: row.is_active,
    };
  }
}
