import {
  ExpenseCategoryListSchema,
  ExpenseCategorySchema,
  ExpenseListSchema,
  ExpenseRowSchema,
  OkSchema,
  PnlItemListSchema,
  PnlSchema,
  RecurringExpenseListSchema,
  RecurringExpenseSchema,
  type CreateRecurringExpense,
  type ExpenseListQuery,
  type ExpenseWrite,
  type PnlQuery,
  type RecurringExpenseListQuery,
  type UpdateExpenseCategory,
} from "@bar/contracts";
import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

// The 11 F① routes (BRIEF-122): expenses, expense categories, recurring monthly costs; the 2 F② reads (BRIEF-131).

const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) search.set(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
};

export function getExpenses(params: ExpenseListQuery) {
  return apiGet(`/expenses${query(params)}`, ExpenseListSchema);
}

export function createExpense(body: ExpenseWrite) {
  return apiPost("/expenses", body, ExpenseRowSchema);
}

export function updateExpense(id: string, body: ExpenseWrite) {
  return apiPatch(`/expenses/${id}`, body, ExpenseRowSchema);
}

export function deleteExpense(id: string, pin: string) {
  return apiDelete(`/expenses/${id}`, OkSchema, { pin });
}

export function getExpenseCategories() {
  return apiGet("/expense-categories", ExpenseCategoryListSchema);
}

export function createExpenseCategory(name: string) {
  return apiPost("/expense-categories", { name }, ExpenseCategorySchema);
}

export function updateExpenseCategory(id: string, body: UpdateExpenseCategory) {
  return apiPatch(`/expense-categories/${id}`, body, ExpenseCategorySchema);
}

export function deleteExpenseCategory(id: string, pin: string) {
  return apiDelete(`/expense-categories/${id}`, OkSchema, { pin });
}

export function getRecurringExpenses(params: RecurringExpenseListQuery = {}) {
  return apiGet(`/recurring-expenses${query(params)}`, RecurringExpenseListSchema);
}

export function createRecurringExpense(body: CreateRecurringExpense) {
  return apiPost("/recurring-expenses", body, RecurringExpenseSchema);
}

export function endRecurringExpense(id: string) {
  return apiPost(`/recurring-expenses/${id}/end`, undefined, RecurringExpenseSchema);
}

export function getPnl(params: PnlQuery) {
  return apiGet(`/pnl${query(params)}`, PnlSchema);
}

export function getPnlItems(params: PnlQuery) {
  return apiGet(`/pnl/items${query(params)}`, PnlItemListSchema);
}
