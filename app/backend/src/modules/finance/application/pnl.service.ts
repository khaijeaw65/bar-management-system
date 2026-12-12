import { Injectable } from '@nestjs/common';
import type { Pnl, PnlItem, PnlMonth, PnlPeriod, PnlQuery } from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { StockCostQuery } from '../../inventory/application/stock-cost.query.js';
import { countsInMonth, monthBounds, monthOf } from '../domain/finance-month.js';
import { dayFigures, pnlFigures } from '../domain/pnl-figures.js';
import { pnlItems } from '../domain/pnl-items.js';
import { isPartial, monthsOf, periodSpan, previousSpan } from '../domain/pnl-period.js';
import type { IMonthExpense, IPnlSpan } from '../domain/pnl.types.js';
import { IExpenseListQuery } from '../domain/ports/expense-list.query.port.js';
import { IPnlQuery } from '../domain/ports/pnl.query.port.js';
import { FinanceTodayService } from './finance-today.service.js';
import type { ILedger, ILedgerRead } from './pnl.service.types.js';

const WEEK_MS = 7 * 24 * 3600 * 1000;

/** P&L of a day, month or year and the margin per menu item (features/expenses-pnl F②). Reads only. */
@Injectable()
export class PnlService {
  public constructor(
    private readonly pnlQuery: IPnlQuery,
    private readonly stockCostQuery: StockCostQuery,
    private readonly expenseListQuery: IExpenseListQuery,
    private readonly todayService: FinanceTodayService,
    private readonly clock: Clock,
  ) {}

  public async summary(query: PnlQuery): Promise<Pnl> {
    const today = await this.todayService.today();
    const current = this.currentRead(query, today);
    const previous = this.previousRead(query, today);
    const ledgers = await Promise.all([this.readLedger(current), this.readLedger(previous)]);
    return this.toPnl([current, previous], ledgers);
  }

  public async items(query: PnlQuery): Promise<PnlItem[]> {
    const span = periodSpan(query);
    const [sales, cost] = await Promise.all([
      this.pnlQuery.itemSales(span),
      this.stockCostQuery.costByBucket(span.from, span.to),
    ]);
    return pnlItems(sales, cost.soldByMenuItem);
  }

  private currentRead(query: PnlQuery, today: string): ILedgerRead {
    const span = periodSpan(query);
    return { period: query.period, span, costSpans: this.costSpansOf(query.period, span), today };
  }

  // Today is compared with last week up to the same time of day (O-4).
  private previousRead(query: PnlQuery, today: string): ILedgerRead {
    const span = previousSpan(query, today);
    const isRunningDay = query.period === 'day' && isPartial(periodSpan(query), today);
    const linesBefore = isRunningDay ? new Date(this.clock.now().getTime() - WEEK_MS) : undefined;
    return { period: query.period, span, costSpans: this.costSpansOf(query.period, span), today, linesBefore };
  }

  // A year is the sum of its months (P-8), this year and last alike, so one year never shows two totals.
  private costSpansOf(period: PnlPeriod, span: IPnlSpan): IPnlSpan[] {
    if (period !== 'year') return [span];
    return monthsOf(span).map((month) => {
      const bounds = monthBounds(month);
      // A year-to-date span stops inside its last month.
      return { from: bounds.first, to: bounds.last < span.to ? bounds.last : span.to };
    });
  }

  private async readLedger(read: ILedgerRead): Promise<ILedger> {
    const [revenue, costs, expenses] = await Promise.all([
      this.pnlQuery.revenueByMonth(read.span, read.linesBefore),
      // At most 12 reads a side (P-8): the stock port answers one range at a time.
      Promise.all(read.costSpans.map(({ from, to }) => this.stockCostQuery.costByBucket(from, to, read.linesBefore))),
      this.readExpenses(read),
    ]);
    return { revenue, costs, expenses };
  }

  // A day takes only what was spent that day; months and years add the recurring costs.
  private async readExpenses({ period, span, today }: ILedgerRead): Promise<IMonthExpense[]> {
    const manual = await this.expenseListQuery.manualTotals({ first: span.from, last: span.to });
    if (period === 'day') return manual;
    return [...manual, ...(await this.readRecurring(span, today))];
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

  private toPnl(reads: [ILedgerRead, ILedgerRead], ledgers: [ILedger, ILedger]): Pnl {
    const [current, previous] = reads;
    const [figures, previousFigures] = ledgers.map((ledger) => this.toFigures(current.period, ledger));
    if (!figures || !previousFigures) throw new Error('P&L needs both periods');
    return {
      period: current.period,
      from: current.span.from,
      to: current.span.to,
      partial: isPartial(current.span, current.today),
      current: figures,
      previous: { ...previousFigures, from: previous.span.from, to: previous.span.to },
      months: current.period === 'year' ? this.toMonths(current.span, ledgers[0]) : undefined,
    };
  }

  private toFigures(period: PnlPeriod, ledger: ILedger): Pnl['current'] {
    const revenues = ledger.revenue.map((row) => row.revenue);
    const figures = pnlFigures({ revenues, costs: ledger.costs, expenses: ledger.expenses });
    return period === 'day' ? dayFigures(figures) : figures;
  }

  private toMonths(span: IPnlSpan, ledger: ILedger): PnlMonth[] {
    return monthsOf(span).map((month, index) => {
      const figures = pnlFigures({
        revenues: ledger.revenue.filter((row) => row.month === month).map((row) => row.revenue),
        costs: ledger.costs.slice(index, index + 1),
        expenses: ledger.expenses.filter((expense) => expense.month === month),
      });
      const { revenue, grossProfit, netProfit } = figures;
      return { month, revenue, grossProfit, netProfit };
    });
  }
}
