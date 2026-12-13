import { z } from 'zod';
import { MoneySchema, UuidSchema } from './common.js';
import { SignedMoneySchema } from './stock.js';

/* Expenses, recurring costs and their categories (features/expenses-pnl P2 · PS2–PS6 · BRIEF-122 P-5). */

const FinanceDateSchema = z.iso.date({ message: 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD' });

const FinanceMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'เดือนต้องเป็นรูปแบบ YYYY-MM');

const ExpenseAmountSchema = z
  .string()
  .regex(/^\d{1,10}\.\d{2}$/, 'จำนวนเงินต้องเป็นตัวเลขทศนิยม 2 ตำแหน่ง')
  .refine((value) => Number(value) > 0, 'จำนวนเงินต้องมากกว่า 0');

const CategoryNameSchema = z.string().trim().min(1, 'กรุณากรอกชื่อหมวด').max(100, 'ชื่อหมวดยาวเกิน 100 ตัวอักษร');

/* ---------- Categories ---------- */

export const ExpenseCategorySchema = z.object({
  id: UuidSchema,
  name: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  isSystem: z.boolean(),
});
export type ExpenseCategory = z.infer<typeof ExpenseCategorySchema>;

export const ExpenseCategoryListSchema = z.array(ExpenseCategorySchema);
export type ExpenseCategoryList = z.infer<typeof ExpenseCategoryListSchema>;

export const CreateExpenseCategorySchema = z.strictObject({ name: CategoryNameSchema });
export type CreateExpenseCategory = z.infer<typeof CreateExpenseCategorySchema>;

export const UpdateExpenseCategorySchema = z
  .strictObject({
    name: CategoryNameSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((body) => body.name !== undefined || body.isActive !== undefined, 'ต้องแก้ไขอย่างน้อย 1 ช่อง');
export type UpdateExpenseCategory = z.infer<typeof UpdateExpenseCategorySchema>;

/** Deleting a category or a manual expense needs the PIN of someone holding `finance:manage` (R5). */
export const FinancePinSchema = z.strictObject({ pin: z.string().regex(/^\d{4}$/, 'PIN ต้องเป็นตัวเลข 4 หลัก') });
export type FinancePin = z.infer<typeof FinancePinSchema>;

/* ---------- Expenses ---------- */

/** Every source a P&L expense row can come from; F① writes `manual` and lists `recurring` (PS6). */
export const ExpenseSourceSchema = z.enum(['manual', 'recurring', 'receipt', 'event', 'payroll']);
export type ExpenseSource = z.infer<typeof ExpenseSourceSchema>;

export const ExpenseRowSchema = z.object({
  source: ExpenseSourceSchema,
  sourceRef: UuidSchema,
  categoryId: UuidSchema,
  categoryName: z.string(),
  categoryDeleted: z.boolean(),
  amount: MoneySchema,
  incurredOn: FinanceDateSchema,
  label: z.string().nullable(),
});
export type ExpenseRow = z.infer<typeof ExpenseRowSchema>;

export const ExpenseListSchema = z.array(ExpenseRowSchema);
export type ExpenseList = z.infer<typeof ExpenseListSchema>;

export const ExpenseListQuerySchema = z
  .strictObject({
    month: FinanceMonthSchema.optional(),
    categoryId: UuidSchema.optional(),
  })
  .refine((query) => (query.month === undefined) !== (query.categoryId === undefined), 'ระบุเดือนหรือหมวดอย่างใดอย่างหนึ่ง');
export type ExpenseListQuery = z.infer<typeof ExpenseListQuerySchema>;

/** The whole form, for create and PATCH alike. */
export const ExpenseWriteSchema = z.strictObject({
  categoryId: UuidSchema,
  amount: ExpenseAmountSchema,
  incurredOn: FinanceDateSchema,
  note: z.string().trim().max(500, 'บันทึกยาวเกิน 500 ตัวอักษร').nullable(),
});
export type ExpenseWrite = z.infer<typeof ExpenseWriteSchema>;

/* ---------- Recurring templates ---------- */

export const RecurringExpenseStatusSchema = z.enum(['active', 'upcoming', 'ended']);
export type RecurringExpenseStatus = z.infer<typeof RecurringExpenseStatusSchema>;

export const RecurringExpenseSchema = z.object({
  id: UuidSchema,
  categoryId: UuidSchema,
  categoryName: z.string(),
  name: z.string(),
  amount: MoneySchema,
  activeFrom: FinanceDateSchema,
  activeUntil: FinanceDateSchema.nullable(),
  status: RecurringExpenseStatusSchema,
});
export type RecurringExpense = z.infer<typeof RecurringExpenseSchema>;

export const RecurringExpenseListSchema = z.array(RecurringExpenseSchema);
export type RecurringExpenseList = z.infer<typeof RecurringExpenseListSchema>;

export const CreateRecurringExpenseSchema = z.strictObject({
  categoryId: UuidSchema,
  name: z.string().trim().min(1, 'กรุณากรอกชื่อรายการ').max(200, 'ชื่อรายการยาวเกิน 200 ตัวอักษร'),
  amount: ExpenseAmountSchema,
  firstMonth: FinanceMonthSchema,
});
export type CreateRecurringExpense = z.infer<typeof CreateRecurringExpenseSchema>;

export const RecurringExpenseListQuerySchema = z.strictObject({
  categoryId: UuidSchema.optional(),
  active: z.literal('true').optional(),
});
export type RecurringExpenseListQuery = z.infer<typeof RecurringExpenseListQuerySchema>;

/* ---------- P&L (BRIEF-131 P-1 … P-10) ---------- */

export const PnlPeriodSchema = z.enum(['day', 'month', 'year']);
export type PnlPeriod = z.infer<typeof PnlPeriodSchema>;

export const PnlQuerySchema = z.strictObject({ period: PnlPeriodSchema, date: FinanceDateSchema });
export type PnlQuery = z.infer<typeof PnlQuerySchema>;

export const PnlExpenseCategorySchema = z.object({
  categoryId: UuidSchema,
  name: z.string(),
  deleted: z.boolean(),
  amount: MoneySchema,
});
export type PnlExpenseCategory = z.infer<typeof PnlExpenseCategorySchema>;

/** Income that is not order revenue (R3): one line per kind with an amount above zero, largest first (BRIEF-149 P-4). */
export const OtherIncomeLineSchema = z.object({
  kind: z.enum(['whole_bar_fee', 'forfeited_deposit', 'ticket']),
  amount: MoneySchema,
});
export type OtherIncomeLine = z.infer<typeof OtherIncomeLineSchema>;

/** `loss`, `grossProfit` and `netProfit` can be negative (P-5). */
export const PnlFiguresSchema = z.object({
  revenue: MoneySchema,
  costSold: MoneySchema,
  comps: MoneySchema,
  waste: MoneySchema,
  loss: SignedMoneySchema,
  grossProfit: SignedMoneySchema,
  /** `total` = the sum of `lines`. */
  otherIncome: z.object({ total: MoneySchema, lines: z.array(OtherIncomeLineSchema) }),
  expenses: z.object({ total: MoneySchema, byCategory: z.array(PnlExpenseCategorySchema) }),
  /** Absent on the day view: monthly costs are not prorated. */
  netProfit: SignedMoneySchema.optional(),
  buckets: z.object({
    soldLines: z.number().int(),
    compLines: z.number().int(),
    wasteLines: z.number().int(),
    returnedLines: z.number().int(),
  }),
  linesWithoutCost: z.number().int(),
});
export type PnlFigures = z.infer<typeof PnlFiguresSchema>;

export const PnlMonthSchema = z.object({
  month: FinanceMonthSchema,
  revenue: MoneySchema,
  grossProfit: SignedMoneySchema,
  netProfit: SignedMoneySchema,
});
export type PnlMonth = z.infer<typeof PnlMonthSchema>;

export const PnlSchema = z.object({
  period: PnlPeriodSchema,
  from: FinanceDateSchema,
  to: FinanceDateSchema,
  /** True while today's business date is inside the period. */
  partial: z.boolean(),
  current: PnlFiguresSchema,
  previous: PnlFiguresSchema.extend({ from: FinanceDateSchema, to: FinanceDateSchema }),
  /** Year view only. */
  months: z.array(PnlMonthSchema).optional(),
});
export type Pnl = z.infer<typeof PnlSchema>;

export const PnlItemSchema = z.object({
  menuItemId: UuidSchema,
  name: z.string(),
  quantity: z.number().int(),
  revenue: MoneySchema,
  cost: MoneySchema.nullable(),
  profit: SignedMoneySchema.nullable(),
  marginPct: z
    .string()
    .regex(/^-?\d+\.\d$/)
    .nullable(),
  costPerUnit: MoneySchema.nullable(),
  hasRecipe: z.boolean(),
});
export type PnlItem = z.infer<typeof PnlItemSchema>;

export const PnlItemListSchema = z.array(PnlItemSchema);
export type PnlItemList = z.infer<typeof PnlItemListSchema>;
