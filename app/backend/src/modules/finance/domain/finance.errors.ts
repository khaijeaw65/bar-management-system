/** The seeded system category is never renamed, deactivated or deleted (PS5). */
export class SystemCategoryError extends Error {
  public constructor(message = 'System category is read-only') {
    super(message);
  }
}

/** Only manual expenses are edited or deleted through the API; other sources own their rows (PS6). */
export class ExpenseNotManualError extends Error {
  public constructor(message = 'Expense is not manual') {
    super(message);
  }
}
