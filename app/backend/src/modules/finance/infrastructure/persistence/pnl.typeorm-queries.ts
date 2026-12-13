import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readText } from '../../../../common/persistence/row-values.js';
import type { IItemSale, IMonthRevenue, IPnlSpan } from '../../domain/pnl.types.js';
import { IPnlQuery } from '../../domain/ports/pnl.query.port.js';
import { ITEM_SALES_SQL, REVENUE_BY_MONTH_SQL } from './pnl.sql.js';

@Injectable()
export class PnlTypeormQueries implements IPnlQuery {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async revenueByMonth(span: IPnlSpan, linesBefore?: Date): Promise<IMonthRevenue[]> {
    const params = [span.from, span.to, linesBefore ?? null];
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(REVENUE_BY_MONTH_SQL, params);
    return rows.map((row) => ({ month: readText(row.month), revenue: readText(row.revenue) }));
  }

  public async itemSales(span: IPnlSpan): Promise<IItemSale[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(ITEM_SALES_SQL, [span.from, span.to, null]);
    return rows.map((row) => this.toItemSale(row));
  }

  private toItemSale(row: Record<string, unknown>): IItemSale {
    const { quantity, hasRecipe } = row;
    if (typeof quantity !== 'number' || typeof hasRecipe !== 'boolean') throw new Error('item sale row is incomplete');
    return {
      menuItemId: readText(row.menuItemId),
      name: readText(row.name),
      quantity,
      revenue: readText(row.revenue),
      hasRecipe,
    };
  }
}
