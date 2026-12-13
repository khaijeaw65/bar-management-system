import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import { IStockCostRepository } from '../../domain/ports/stock-cost.repository.port.js';
import type { ICostRange, ILineCostRow, LineBucket } from '../../domain/stock-cost.types.js';
import { LINE_COSTS_SQL, LOSS_COST_SQL } from './stock-cost.sql.js';

@Injectable()
export class StockCostTypeormReader implements IStockCostRepository {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async lineCosts(range: ICostRange): Promise<ILineCostRow[]> {
    const params = [range.from, range.to, range.linesBefore ?? null];
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(LINE_COSTS_SQL, params);
    return rows.map((row) => this.toLineCost(row));
  }

  public async lossCost(range: ICostRange): Promise<string> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(LOSS_COST_SQL, [range.from, range.to]);
    return readText(rows[0]?.loss);
  }

  private toLineCost(row: Record<string, unknown>): ILineCostRow {
    return {
      bucket: this.toBucket(row.bucket),
      menuItemId: readOptionalText(row.menuItemId),
      cost: readText(row.cost),
      lines: this.toCount(row.lines),
      quantity: this.toCount(row.quantity),
      linesWithoutCost: this.toCount(row.linesWithoutCost),
    };
  }

  private toBucket(value: unknown): LineBucket {
    if (value === 'sold' || value === 'comp' || value === 'waste' || value === 'returned') return value;
    throw new Error(`Unknown line bucket ${String(value)}`);
  }

  private toCount(value: unknown): number {
    if (typeof value !== 'number') throw new Error('row is missing a count');
    return value;
  }
}
