import type { ExpenseRow, RecurringExpense } from '@bar/contracts';
import { recurringStatus } from '../domain/finance-month.js';
import type {
  IManualExpenseRow,
  IMonthBounds,
  IRecurringExpense,
  ISourcedExpenseRow,
} from '../domain/finance.types.js';
import type { IMonthExpenseSources } from './finance-service.types.js';

/** The merged month list keeps the bound each of its reads has (NEST-44, P-8). */
const MONTH_LIST_LIMIT = 500;

const SOURCE_RANK: Record<ExpenseRow['source'], number> = { manual: 0, recurring: 1, receipt: 2, event: 3, payroll: 4 };

interface IOrderedRow {
  row: ExpenseRow;
  createdAt: Date;
  lineNo: number;
}

export function manualExpenseRow(expense: IManualExpenseRow): ExpenseRow {
  return {
    source: 'manual',
    sourceRef: expense.id,
    categoryId: expense.categoryId,
    categoryName: expense.categoryName,
    categoryDeleted: expense.categoryDeleted,
    amount: expense.amount,
    incurredOn: expense.incurredOn,
    label: expense.note,
  };
}

/** A template's row for one month: dated the month's 1st, labelled with the template's name. */
export function recurringExpenseRow(template: IRecurringExpense, bounds: IMonthBounds): ExpenseRow {
  return {
    source: 'recurring',
    sourceRef: template.id,
    categoryId: template.categoryId,
    categoryName: template.categoryName,
    categoryDeleted: template.categoryDeleted,
    amount: template.amount,
    incurredOn: bounds.first,
    label: template.name,
  };
}

/** A receipt line, a performer fee or a payroll row: read-only, edited where it was written (PS6). */
export function sourcedExpenseRow(expense: ISourcedExpenseRow): ExpenseRow {
  return {
    source: expense.source,
    sourceRef: expense.sourceRef,
    categoryId: expense.categoryId,
    categoryName: expense.categoryName,
    categoryDeleted: expense.categoryDeleted,
    amount: expense.amount,
    incurredOn: expense.incurredOn,
    label: expense.label,
  };
}

/**
 * P-8 order: newest `incurredOn` first, then manual → recurring → receipt → event → payroll, then newest created
 * first (a receipt's lines in line order). Sliced to 500 after the merge.
 */
export function monthRows(sources: IMonthExpenseSources, bounds: IMonthBounds): ExpenseRow[] {
  const ordered: IOrderedRow[] = [
    ...sources.manual.map((expense) => ({ row: manualExpenseRow(expense), createdAt: expense.createdAt, lineNo: 0 })),
    ...sources.templates.map((template) => ({
      row: recurringExpenseRow(template, bounds),
      createdAt: template.createdAt,
      lineNo: 0,
    })),
    ...sources.sourced.map((expense) => ({
      row: sourcedExpenseRow(expense),
      createdAt: expense.createdAt,
      lineNo: expense.lineNo,
    })),
  ];
  return ordered
    .sort(compareRows)
    .slice(0, MONTH_LIST_LIMIT)
    .map((entry) => entry.row);
}

export function recurringExpenseResponse(template: IRecurringExpense, today: string): RecurringExpense {
  return {
    id: template.id,
    categoryId: template.categoryId,
    categoryName: template.categoryName,
    name: template.name,
    amount: template.amount,
    activeFrom: template.activeFrom,
    activeUntil: template.activeUntil,
    status: recurringStatus(template, today),
  };
}

function compareRows(a: IOrderedRow, b: IOrderedRow): number {
  if (a.row.incurredOn !== b.row.incurredOn) return a.row.incurredOn < b.row.incurredOn ? 1 : -1;
  const rank = SOURCE_RANK[a.row.source] - SOURCE_RANK[b.row.source];
  if (rank !== 0) return rank;
  const created = b.createdAt.getTime() - a.createdAt.getTime();
  if (created !== 0) return created;
  return a.lineNo - b.lineNo;
}
