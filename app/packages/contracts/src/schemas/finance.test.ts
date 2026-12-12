import { ErrorCodeSchema } from './errors.js';
import {
  CreateExpenseCategorySchema,
  CreateRecurringExpenseSchema,
  ExpenseListQuerySchema,
  ExpenseRowSchema,
  ExpenseWriteSchema,
  FinancePinSchema,
  PnlFiguresSchema,
  PnlQuerySchema,
  RecurringExpenseListQuerySchema,
  UpdateExpenseCategorySchema,
} from './finance.js';

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';

const VALID_EXPENSE = { categoryId: CATEGORY_ID, amount: '2800.00', incurredOn: '2026-11-30', note: '  ค่าน้ำ พ.ย. ' };

describe('Expense categories', () => {
  it('trims a name and refuses an empty or over-100 name', () => {
    expect(CreateExpenseCategorySchema.parse({ name: '  ค่าโฆษณา ' })).toEqual({ name: 'ค่าโฆษณา' });
    expect(CreateExpenseCategorySchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(CreateExpenseCategorySchema.safeParse({ name: 'ก'.repeat(101) }).success).toBe(false);
  });

  it('needs at least one of name / isActive on update and refuses unknown keys', () => {
    expect(UpdateExpenseCategorySchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(UpdateExpenseCategorySchema.safeParse({}).success).toBe(false);
    expect(UpdateExpenseCategorySchema.safeParse({ sortOrder: 2 }).success).toBe(false);
  });
});

describe('FinancePinSchema', () => {
  it('takes exactly 4 digits', () => {
    expect(FinancePinSchema.parse({ pin: '1234' })).toEqual({ pin: '1234' });
    for (const pin of ['12', '12345', 'abcd']) {
      const parsed = FinancePinSchema.safeParse({ pin });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.message).toBe('PIN ต้องเป็นตัวเลข 4 หลัก');
    }
  });
});

describe('ExpenseWriteSchema', () => {
  it('accepts the whole form, trims the note and allows a null note', () => {
    expect(ExpenseWriteSchema.parse(VALID_EXPENSE).note).toBe('ค่าน้ำ พ.ย.');
    expect(ExpenseWriteSchema.parse({ ...VALID_EXPENSE, note: null }).note).toBeNull();
  });

  it('refuses a zero, negative, 3-decimal or whole-number amount', () => {
    for (const amount of ['0', '0.00', '-1.00', '12.345', '100', '12345678901.00']) {
      expect(ExpenseWriteSchema.safeParse({ ...VALID_EXPENSE, amount }).success, amount).toBe(false);
    }
  });

  it('refuses an impossible date, a missing key and a note over 500 chars', () => {
    expect(ExpenseWriteSchema.safeParse({ ...VALID_EXPENSE, incurredOn: '2026-02-30' }).success).toBe(false);
    const { note: _note, ...withoutNote } = VALID_EXPENSE;
    expect(ExpenseWriteSchema.safeParse(withoutNote).success).toBe(false);
    expect(ExpenseWriteSchema.safeParse({ ...VALID_EXPENSE, note: 'ก'.repeat(501) }).success).toBe(false);
  });
});

describe('ExpenseListQuerySchema', () => {
  it('takes exactly one of month / categoryId', () => {
    expect(ExpenseListQuerySchema.parse({ month: '2026-11' })).toEqual({ month: '2026-11' });
    expect(ExpenseListQuerySchema.parse({ categoryId: CATEGORY_ID })).toEqual({ categoryId: CATEGORY_ID });
    expect(ExpenseListQuerySchema.safeParse({}).success).toBe(false);
    expect(ExpenseListQuerySchema.safeParse({ month: '2026-11', categoryId: CATEGORY_ID }).success).toBe(false);
    expect(ExpenseListQuerySchema.safeParse({ month: '2026-13' }).success).toBe(false);
  });
});

describe('ExpenseRowSchema', () => {
  it('lists every source and refuses an unknown one', () => {
    const row = {
      source: 'recurring',
      sourceRef: CATEGORY_ID,
      categoryId: CATEGORY_ID,
      categoryName: 'ค่าเช่า',
      categoryDeleted: false,
      amount: '25000.00',
      incurredOn: '2026-11-01',
      label: 'ค่าเช่าร้าน',
    };
    for (const source of ['manual', 'recurring', 'receipt', 'event', 'payroll']) {
      expect(ExpenseRowSchema.safeParse({ ...row, source }).success, source).toBe(true);
    }
    expect(ExpenseRowSchema.safeParse({ ...row, source: 'tip' }).success).toBe(false);
  });
});

describe('Recurring templates', () => {
  it('takes a first month as YYYY-MM and a positive amount', () => {
    const body = { categoryId: CATEGORY_ID, name: ' ค่าเช่า ', amount: '25000.00', firstMonth: '2027-01' };
    expect(CreateRecurringExpenseSchema.parse(body).name).toBe('ค่าเช่า');
    expect(CreateRecurringExpenseSchema.safeParse({ ...body, firstMonth: '2027-1' }).success).toBe(false);
    expect(CreateRecurringExpenseSchema.safeParse({ ...body, amount: '0.00' }).success).toBe(false);
    expect(CreateRecurringExpenseSchema.safeParse({ ...body, name: '' }).success).toBe(false);
  });

  it('filters active only with the literal true', () => {
    expect(RecurringExpenseListQuerySchema.parse({ active: 'true' })).toEqual({ active: 'true' });
    expect(RecurringExpenseListQuerySchema.safeParse({ active: 'yes' }).success).toBe(false);
  });
});

describe('Finance error codes', () => {
  it('registers SYSTEM_CATEGORY and EXPENSE_NOT_MANUAL', () => {
    expect(ErrorCodeSchema.parse('SYSTEM_CATEGORY')).toBe('SYSTEM_CATEGORY');
    expect(ErrorCodeSchema.parse('EXPENSE_NOT_MANUAL')).toBe('EXPENSE_NOT_MANUAL');
  });
});

describe('P&L', () => {
  const figures = {
    revenue: '1080.00',
    costSold: '174.00',
    comps: '46.00',
    waste: '46.00',
    loss: '-8.00',
    grossProfit: '-20.00',
    otherIncome: { total: '0.00', lines: [] },
    expenses: { total: '0.00', byCategory: [] },
    buckets: { soldLines: 5, compLines: 1, wasteLines: 1, returnedLines: 2 },
    linesWithoutCost: 0,
  };

  it('takes a day, month or year with a full date and refuses anything else', () => {
    expect(PnlQuerySchema.parse({ period: 'year', date: '2026-06-01' })).toEqual({ period: 'year', date: '2026-06-01' });
    for (const query of [
      { period: 'week', date: '2026-06-01' },
      { period: 'month', date: '2026-06' },
      { period: 'month', date: '2026-13-01' },
      { period: 'month' },
    ]) {
      expect(PnlQuerySchema.safeParse(query).success).toBe(false);
    }
  });

  it('allows a negative loss and profit, a day with no net profit, and no negative revenue', () => {
    expect(PnlFiguresSchema.parse(figures)).toEqual(figures);
    expect(PnlFiguresSchema.safeParse({ ...figures, netProfit: '-1314.00' }).success).toBe(true);
    expect(PnlFiguresSchema.safeParse({ ...figures, revenue: '-1.00' }).success).toBe(false);
  });
});
