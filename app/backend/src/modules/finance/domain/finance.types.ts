export interface IExpenseCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
}

export interface IExpenseCategoryPatch {
  name?: string;
  isActive?: boolean;
}

/** A stored expense row; only `manual` rows are written through the API (PS6). */
export interface IExpense {
  id: string;
  categoryId: string;
  source: 'manual' | 'event' | 'payroll';
}

export interface IExpenseWrite {
  categoryId: string;
  amount: string;
  incurredOn: string;
  note: string | null;
}

/** A manual expense as the list shows it, with its category's name even after the category is deleted. */
export interface IManualExpenseRow {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryDeleted: boolean;
  amount: string;
  incurredOn: string;
  note: string | null;
  createdAt: Date;
}

/** A receipt expense line, a published event's performer fee or a payroll row, as the list shows it (P-6). */
export interface ISourcedExpenseRow {
  source: 'receipt' | 'event' | 'payroll';
  sourceRef: string;
  categoryId: string;
  categoryName: string;
  categoryDeleted: boolean;
  amount: string;
  incurredOn: string;
  label: string | null;
  createdAt: Date;
  /** Line order inside its receipt; 0 for the other sources. */
  lineNo: number;
}

export interface IRecurringExpense {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryDeleted: boolean;
  name: string;
  amount: string;
  activeFrom: string;
  activeUntil: string | null;
  createdAt: Date;
}

export interface IRecurringExpenseWrite {
  categoryId: string;
  name: string;
  amount: string;
  activeFrom: string;
}

export interface IRecurringExpenseFilter {
  categoryId: string | null;
  openOnly: boolean;
}

/** Who deleted a row and when — the caller, at the time the PIN was accepted. */
export interface ISoftDelete {
  id: string;
  deletedBy: string;
  deletedAt: Date;
}

/** First and last calendar day of a business month, `YYYY-MM-DD`. */
export interface IMonthBounds {
  first: string;
  last: string;
}

/** The template dates the counts-in-month and status rules read (P-4). */
export interface ITemplateSpan {
  activeFrom: string;
  activeUntil: string | null;
}
