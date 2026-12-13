import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { readText } from '../../../../common/persistence/row-values.js';
import type {
  IManualExpenseRow,
  IMonthBounds,
  IRecurringExpense,
  ISourcedExpenseRow,
} from '../../domain/finance.types.js';
import { IExpenseListQuery } from '../../domain/ports/expense-list.query.port.js';
import type { IMonthExpense } from '../../domain/pnl.types.js';
import {
  EVENT_LIST_SQL,
  EVENT_TOTALS_SQL,
  PAYROLL_LIST_SQL,
  PAYROLL_TOTALS_SQL,
  PERFORMER_CATEGORY_NAME,
  RECEIPT_CATEGORY_NAME,
  RECEIPT_LIST_SQL,
  RECEIPT_TOTALS_SQL,
  SYSTEM_CATEGORIES_SQL,
  toSourcedRow,
} from './expense-source.sql.js';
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

  public async sourcedInMonth(bounds: IMonthBounds): Promise<ISourcedExpenseRow[]> {
    const { receipt, performer } = await this.systemCategoryIds();
    const lists = await Promise.all([
      this.query(RECEIPT_LIST_SQL, [bounds.first, bounds.last, receipt]),
      this.query(EVENT_LIST_SQL, [bounds.first, bounds.last, performer]),
      this.query(PAYROLL_LIST_SQL, [bounds.first, bounds.last]),
    ]);
    return lists.flat().map((row) => toSourcedRow(row));
  }

  public async sourcedTotals(bounds: IMonthBounds): Promise<IMonthExpense[]> {
    const { receipt, performer } = await this.systemCategoryIds();
    const totals = await Promise.all([
      this.query(RECEIPT_TOTALS_SQL, [bounds.first, bounds.last, receipt]),
      this.query(EVENT_TOTALS_SQL, [bounds.first, bounds.last, performer]),
      this.query(PAYROLL_TOTALS_SQL, [bounds.first, bounds.last]),
    ]);
    return totals.flat().map((row) => toMonthExpense(row));
  }

  // A missing system category is a broken install: fail the read rather than drop its rows (P-2).
  private async systemCategoryIds(): Promise<Record<'receipt' | 'performer', string>> {
    const rows = await this.query(SYSTEM_CATEGORIES_SQL, [[RECEIPT_CATEGORY_NAME, PERFORMER_CATEGORY_NAME]]);
    const idOf = (name: string): string => {
      const found = rows.find((row) => row.name === name);
      if (!found) throw new Error(`system expense category ${name} is missing`);
      return readText(found.id);
    };
    return { receipt: idOf(RECEIPT_CATEGORY_NAME), performer: idOf(PERFORMER_CATEGORY_NAME) };
  }

  private async query(sql: string, params: unknown[]): Promise<Array<Record<string, unknown>>> {
    return await this.txHost.tx.query(sql, params);
  }

  private async manualRows(sql: string, params: string[]): Promise<IManualExpenseRow[]> {
    const rows: Array<Record<string, unknown>> = await this.txHost.tx.query(sql, params);
    return rows.map((row) => toManualRow(row));
  }
}
