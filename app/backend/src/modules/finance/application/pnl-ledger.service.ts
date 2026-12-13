import { Injectable } from '@nestjs/common';
import { StockCostQuery } from '../../inventory/application/stock-cost.query.js';
import { countsInMonth, monthBounds, monthOf } from '../domain/finance-month.js';
import { monthsOf, spanUntil } from '../domain/pnl-period.js';
import type { IMonthExpense, IMonthOtherIncome, IPnlSpan } from '../domain/pnl.types.js';
import { IExpenseListQuery } from '../domain/ports/expense-list.query.port.js';
import { IOtherIncomeQuery } from '../domain/ports/other-income.query.port.js';
import { IPnlQuery } from '../domain/ports/pnl.query.port.js';
import type { ILedger, ILedgerRead } from './pnl.service.types.js';

/** Everything one side of the P&L comparison is built from (features/expenses-pnl F②, F③). Reads only. */
@Injectable()
export class PnlLedgerService {
  public constructor(
    private readonly pnlQuery: IPnlQuery,
    private readonly stockCostQuery: StockCostQuery,
    private readonly expenseListQuery: IExpenseListQuery,
    private readonly otherIncomeQuery: IOtherIncomeQuery,
  ) {}

  public async read(read: ILedgerRead): Promise<ILedger> {
    const [revenue, costs, expenses, otherIncome] = await Promise.all([
      this.pnlQuery.revenueByMonth(read.span, read.linesBefore),
      // At most 12 reads a side (P-8): the stock port answers one range at a time.
      Promise.all(read.costSpans.map(({ from, to }) => this.stockCostQuery.costByBucket(from, to, read.linesBefore))),
      this.readExpenses(read),
      this.readOtherIncome(read),
    ]);
    return { revenue, costs, expenses, otherIncome };
  }

  // A day takes only what is dated that day; months and years add the recurring costs.
  private async readExpenses({ period, span, today }: ILedgerRead): Promise<IMonthExpense[]> {
    const [manual, sourced] = await Promise.all([
      this.expenseListQuery.manualTotals({ first: span.from, last: span.to }),
      this.readSourced(span, today),
    ]);
    if (period === 'day') return [...manual, ...sourced];
    return [...manual, ...sourced, ...(await this.readRecurring(span, today))];
  }

  // Receipt lines, performer fees and payroll rows dated after today do not count yet (BRIEF-149 P-7).
  private async readSourced(span: IPnlSpan, today: string): Promise<IMonthExpense[]> {
    const counted = spanUntil(span, today);
    if (!counted) return [];
    return await this.expenseListQuery.sourcedTotals({ first: counted.from, last: counted.to });
  }

  private async readOtherIncome({ span, today }: ILedgerRead): Promise<IMonthOtherIncome[]> {
    const counted = spanUntil(span, today);
    if (!counted) return [];
    return await this.otherIncomeQuery.totalsByMonth(counted);
  }

  // Months that have not started carry no recurring cost (P-9); a part month carries the whole amount (O-7).
  private async readRecurring(span: IPnlSpan, today: string): Promise<IMonthExpense[]> {
    const months = monthsOf(span).filter((month) => month <= monthOf(today));
    const first = months[0];
    const last = months.at(-1);
    if (!first || !last) return [];
    const templates = await this.expenseListQuery.templatesStartedBy(monthBounds(last).last, monthBounds(first).first);
    return months.flatMap((month) =>
      templates
        .filter((template) => countsInMonth(template, monthBounds(month)))
        .map((template) => ({
          month,
          categoryId: template.categoryId,
          categoryName: template.categoryName,
          categoryDeleted: template.categoryDeleted,
          amount: template.amount,
        })),
    );
  }
}
