import type { ExpenseRow, RecurringExpense } from '@bar/contracts';
import { recurringStatus } from '../domain/finance-month.js';
import type { IManualExpenseRow, IMonthBounds, IRecurringExpense } from '../domain/finance.types.js';

interface IOrderedRow {
  row: ExpenseRow;
  sourceRank: number;
  createdAt: Date;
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

/** P-4 order: newest `incurredOn` first, then manual before recurring, then newest created first. */
export function monthRows(
  manual: IManualExpenseRow[],
  templates: IRecurringExpense[],
  bounds: IMonthBounds,
): ExpenseRow[] {
  const ordered: IOrderedRow[] = [
    ...manual.map((expense) => ({ row: manualExpenseRow(expense), sourceRank: 0, createdAt: expense.createdAt })),
    ...templates.map((template) => ({
      row: recurringExpenseRow(template, bounds),
      sourceRank: 1,
      createdAt: template.createdAt,
    })),
  ];
  return ordered.sort(compareRows).map((entry) => entry.row);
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
  if (a.sourceRank !== b.sourceRank) return a.sourceRank - b.sourceRank;
  return b.createdAt.getTime() - a.createdAt.getTime();
}
