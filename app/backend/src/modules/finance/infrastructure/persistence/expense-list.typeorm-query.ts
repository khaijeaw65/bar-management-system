import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { IManualExpenseRow, IMonthBounds, IRecurringExpense } from '../../domain/finance.types.js';
import { IExpenseListQuery } from '../../domain/ports/expense-list.query.port.js';
import type { IMonthExpense } from '../../domain/pnl.types.js';
import {
  MANUAL_BY_ID_SQL,
  MANUAL_IN_MONTH_SQL,
  MANUAL_OF_CATEGORY_SQL,
  MANUAL_TOTALS_SQL,
  TEMPLATES_STARTED_BY_SQL,
  toManualRow,
  toMonthExpense,
  toRecurring,
} from './finance.sql.js';

@Injectable()
export class ExpenseListTypeormQuery implements IExpenseListQuery {
  public constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}

  public async manualInMonth(bounds: IMonthBounds): Promise<IManualExpenseRow[]> {
    return await this.manualRows(MANUAL_IN_MONTH_SQL, [bounds.first, bounds.last]);
  }

  public async manualOfCategory(categoryId: string): Promise<IManualExpenseRow[]> {
    return await this.manualRows(MANUAL_OF_CATEGORY_SQL, [categoryId]);
  }

  public async manualById(id: string): Promise<IManualExpenseRow | null> {
    const [row] = await this.manualRows(MANUAL_BY_ID_SQL, [id]);
    return row ?? null;
  }

  public async manualTotals(bounds: IMonthBounds): Promise<IMonthExpense[]> {
    const params = [bounds.first, bounds.last];
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(MANUAL_TOTALS_SQL, params);
    return rows.map((row) => toMonthExpense(row));
  }

  public async templatesStartedBy(lastDay: string, firstDay: string): Promise<IRecurringExpense[]> {
    const params = [lastDay, firstDay];
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(TEMPLATES_STARTED_BY_SQL, params);
    return rows.map((row) => toRecurring(row));
  }

  private async manualRows(sql: string, params: string[]): Promise<IManualExpenseRow[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(sql, params);
    return rows.map((row) => toManualRow(row));
  }
}
