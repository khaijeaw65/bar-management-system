import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readDate } from '../../../../common/persistence/row-values.js';
import { IStockHistoryRepository } from '../../domain/ports/stock-history.repository.port.js';
import type { IHistoryPageQuery, IHistoryRow } from '../../domain/stock-loss.types.js';
import { HISTORY_PAGE_SQL, HISTORY_ROW_EXISTS_SQL } from './stock-history.sql.js';

@Injectable()
export class StockHistoryTypeormRepository implements IStockHistoryRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async exists(transactionId: string): Promise<boolean> {
    const rows: unknown[] = await this.txHost.tx.query(HISTORY_ROW_EXISTS_SQL, [transactionId]);
    return rows.length > 0;
  }

  public async page(query: IHistoryPageQuery): Promise<IHistoryRow[]> {
    const rows: IHistoryRow[] = await this.txHost.tx.query(HISTORY_PAGE_SQL, [
      query.inventoryItemId,
      query.txType,
      query.cursorId,
      query.limit,
    ]);
    return rows.map((row) => ({
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      itemName: row.itemName,
      txType: row.txType,
      deltaQuantity: row.deltaQuantity,
      reason: row.reason,
      notes: row.notes,
      unitCostSnapshot: row.unitCostSnapshot,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      createdBy: row.createdBy,
      createdAt: readDate(row.createdAt),
    }));
  }
}
