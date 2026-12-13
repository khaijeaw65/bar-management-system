import {
  CreateExpenseCategorySchema,
  CreateRecurringExpenseSchema,
  ExpenseWriteSchema,
  FinancePinSchema,
  PnlQuerySchema,
  RecurringExpenseListQuerySchema,
  UpdateExpenseCategorySchema,
  type ExpenseCategory,
  type ExpenseRow,
  type ExpenseSource,
  type RecurringExpense,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { businessToday } from "@/lib/utils/business-date";
import { categorySeed, expenseSeed, templateSeed, type StoredCategory, type StoredExpense, type StoredTemplate } from "./finance-fixture";
import { pnlFor, pnlItemsFor } from "./finance-pnl-fixture";
import { logWrite, mockWrites } from "./inventory";

// BRIEF-134 §4: the F① routes (BRIEF-122) on the P-3 fixture. Only PIN 1234 passes (R5).
const MOCK_PIN = "1234";

type FinanceControl =
  | { kind: "listMode"; mode: "empty" | "error" | null }
  | { kind: "pnlMode"; mode: "loading" | "empty" | "error" | "noRecipe" | null }
  | { kind: "itemsMode"; mode: "empty" | "long" | null };

let categories = categorySeed();
let expenses = expenseSeed();
let templates = templateSeed();
let listMode: "empty" | "error" | null = null;
let pnlMode: "loading" | "empty" | "error" | "noRecipe" | null = null;
let itemsMode: "empty" | "long" | null = null;

export function resetFinance(): void {
  categories = categorySeed();
  expenses = expenseSeed();
  templates = templateSeed();
  listMode = null;
  pnlMode = null;
  itemsMode = null;
}

/** e2e handle (window.__posMock.finance): the list switch and read-back of the shared write log. */
export const financeMockControls = {
  control(value: FinanceControl) {
    if (value.kind === "listMode") listMode = value.mode;
    if (value.kind === "pnlMode") pnlMode = value.mode;
    if (value.kind === "itemsMode") itemsMode = value.mode;
  },
  writes: () => mockWrites(),
};

// Own helper: importing handlers.ts's json() would make an import cycle (inventory.ts note).
function json(data: unknown, status = 200, code = "", message: string | string[] = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const invalid = (messages: string[]) => json(null, 400, "VALIDATION_ERROR", messages);
const notFound = (message: string) => json(null, 404, "NOT_FOUND", message);
const pinInvalid = () => json(null, 422, "PIN_INVALID", "PIN ไม่ถูกต้อง");
// The mock has no venue cutoff; at e2e time (10:00 Bangkok) the business date is the calendar date.
const today = () => businessToday(new Date(), "00:00");
const monthEnd = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

/** Categories are soft-deleted only, so every id a row or template holds resolves. */
function categoryOf(id: string) {
  const found = categories.find((entry) => entry.id === id);
  if (!found) throw new Error(`finance mock: unknown category ${id}`);
  return found;
}

const usableCategory = (id: string) => {
  const found = categories.find((entry) => entry.id === id);
  return found !== undefined && !found.deleted && found.isActive && !found.isSystem;
};

const categoryView = ({ id, name, sortOrder, isActive, isSystem }: StoredCategory): ExpenseCategory => ({ id, name, sortOrder, isActive, isSystem });

function rowOf(entry: Pick<StoredExpense, "id" | "categoryId" | "amount" | "incurredOn" | "label">, source: ExpenseSource): ExpenseRow {
  const category = categoryOf(entry.categoryId);
  return {
    source,
    sourceRef: entry.id,
    categoryId: entry.categoryId,
    categoryName: category.name,
    categoryDeleted: category.deleted,
    amount: entry.amount,
    incurredOn: entry.incurredOn,
    label: entry.label,
  };
}

function templateView(entry: StoredTemplate): RecurringExpense {
  const status = entry.activeUntil !== null ? "ended" : entry.activeFrom > today() ? "upcoming" : "active";
  return { ...entry, categoryName: categoryOf(entry.categoryId).name, status };
}

/** Manual rows dated in the month + one row per template counting in it, newest first, manual before recurring. */
function monthRows(month: string): ExpenseRow[] {
  const first = `${month}-01`;
  const dated = expenses.filter((entry) => !entry.deleted && entry.incurredOn.startsWith(month)).map((entry) => rowOf(entry, entry.source));
  const recurring = templates
    .filter((entry) => entry.activeFrom <= monthEnd(month) && (entry.activeUntil === null || entry.activeUntil >= first))
    .map((entry) => rowOf({ ...entry, incurredOn: first, label: entry.name }, "recurring"));
  // A stable sort keeps manual rows ahead of recurring ones on the same date.
  return [...dated, ...recurring].sort((left, right) => right.incurredOn.localeCompare(left.incurredOn));
}

function checkPin(body: unknown) {
  const parsed = FinancePinSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
  return parsed.data.pin === MOCK_PIN ? null : pinInvalid();
}

const byNameTh = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, "th");

const expenseHandlers = [
  http.get("*/api/expenses", ({ request }) => {
    const params = new URL(request.url).searchParams;
    const month = params.get("month");
    const categoryId = params.get("categoryId");
    if (categoryId !== null && month === null) {
      const rows = expenses.filter((entry) => !entry.deleted && entry.source === "manual" && entry.categoryId === categoryId);
      return json(rows.map((entry) => rowOf(entry, "manual")).sort((left, right) => right.incurredOn.localeCompare(left.incurredOn)));
    }
    if (month === null || categoryId !== null) return invalid(["ระบุเดือนหรือหมวดอย่างใดอย่างหนึ่ง"]);
    if (listMode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    return json(listMode === "empty" ? [] : monthRows(month));
  }),
  http.post("*/api/expenses", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = ExpenseWriteSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (!usableCategory(parsed.data.categoryId)) return invalid(["หมวดนี้ใช้ไม่ได้"]);
    const { note, ...fields } = parsed.data;
    const added: StoredExpense = { id: crypto.randomUUID(), source: "manual", ...fields, label: note, deleted: false };
    expenses = [...expenses, added];
    return json(rowOf(added, "manual"), 201);
  }),
  http.patch("*/api/expenses/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    const found = expenses.find((entry) => entry.id === params.id && !entry.deleted);
    if (!found) return notFound("ไม่พบค่าใช้จ่าย");
    if (found.source !== "manual") return json(null, 409, "EXPENSE_NOT_MANUAL", "แก้ได้เฉพาะรายการที่บันทึกเอง");
    const parsed = ExpenseWriteSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (!usableCategory(parsed.data.categoryId)) return invalid(["หมวดนี้ใช้ไม่ได้"]);
    const { note, ...fields } = parsed.data;
    const next: StoredExpense = { ...found, ...fields, label: note };
    expenses = expenses.map((entry) => (entry.id === found.id ? next : entry));
    return json(rowOf(next, "manual"));
  }),
  http.delete("*/api/expenses/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    const found = expenses.find((entry) => entry.id === params.id && !entry.deleted);
    if (!found) return notFound("ไม่พบค่าใช้จ่าย");
    if (found.source !== "manual") return json(null, 409, "EXPENSE_NOT_MANUAL", "ลบได้เฉพาะรายการที่บันทึกเอง");
    const refused = checkPin(body);
    if (refused) return refused;
    expenses = expenses.map((entry) => (entry.id === found.id ? { ...entry, deleted: true } : entry));
    return json({ ok: true });
  }),
];

const categoryHandlers = [
  http.get("*/api/expense-categories", () =>
    json(categories.filter((entry) => !entry.deleted).sort((left, right) => left.sortOrder - right.sortOrder || byNameTh(left, right)).map(categoryView)),
  ),
  http.post("*/api/expense-categories", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = CreateExpenseCategorySchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const sortOrder = Math.max(0, ...categories.map((entry) => entry.sortOrder)) + 1;
    const added: StoredCategory = { id: crypto.randomUUID(), name: parsed.data.name, sortOrder, isActive: true, isSystem: false, deleted: false };
    categories = [...categories, added];
    return json(categoryView(added), 201);
  }),
  http.patch("*/api/expense-categories/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    const found = categories.find((entry) => entry.id === params.id && !entry.deleted);
    if (!found) return notFound("ไม่พบหมวด");
    if (found.isSystem) return json(null, 409, "SYSTEM_CATEGORY", "หมวดระบบแก้ไม่ได้");
    const parsed = UpdateExpenseCategorySchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const next = { ...found, ...parsed.data };
    categories = categories.map((entry) => (entry.id === found.id ? next : entry));
    return json(categoryView(next));
  }),
  http.delete("*/api/expense-categories/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    const found = categories.find((entry) => entry.id === params.id && !entry.deleted);
    if (!found) return notFound("ไม่พบหมวด");
    if (found.isSystem) return json(null, 409, "SYSTEM_CATEGORY", "หมวดระบบลบไม่ได้");
    const refused = checkPin(body);
    if (refused) return refused;
    categories = categories.map((entry) => (entry.id === found.id ? { ...entry, deleted: true } : entry));
    templates = templates.map((entry) => (entry.categoryId === found.id && entry.activeUntil === null ? { ...entry, activeUntil: today() } : entry));
    return json({ ok: true });
  }),
];

const recurringHandlers = [
  http.get("*/api/recurring-expenses", ({ request }) => {
    const parsed = RecurringExpenseListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const { categoryId, active } = parsed.data;
    const rows = templates
      .filter((entry) => !categoryOf(entry.categoryId).deleted)
      .filter((entry) => (categoryId === undefined || entry.categoryId === categoryId) && (active === undefined || entry.activeUntil === null))
      .sort((left, right) => right.activeFrom.localeCompare(left.activeFrom) || byNameTh(left, right));
    return json(rows.map(templateView));
  }),
  http.post("*/api/recurring-expenses", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = CreateRecurringExpenseSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (!usableCategory(parsed.data.categoryId)) return invalid(["หมวดนี้ใช้ไม่ได้"]);
    if (parsed.data.firstMonth < today().slice(0, 7)) return invalid(["เดือนเริ่มต้องไม่ก่อนเดือนนี้"]);
    const { firstMonth, ...rest } = parsed.data;
    const added: StoredTemplate = { id: crypto.randomUUID(), ...rest, activeFrom: `${firstMonth}-01`, activeUntil: null };
    templates = [...templates, added];
    return json(templateView(added), 201);
  }),
  http.post("*/api/recurring-expenses/:id/end", ({ request, params }) => {
    logWrite(request, null);
    const found = templates.find((entry) => entry.id === params.id);
    if (!found) return notFound("ไม่พบค่าใช้จ่ายประจำ");
    if (found.activeUntil !== null) return invalid(["ค่าใช้จ่ายประจำนี้สิ้นสุดแล้ว"]);
    const next = { ...found, activeUntil: monthEnd(today().slice(0, 7)) };
    templates = templates.map((entry) => (entry.id === found.id ? next : entry));
    return json(templateView(next));
  }),
];

// BRIEF-135 P-5 / P-6: the two F② reads on the board data. "loading" holds the answer until the switch is released.
const pnlHandlers = [
  http.get("*/api/pnl", async ({ request }) => {
    const parsed = PnlQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    while (pnlMode === "loading") await delay(50);
    if (pnlMode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาดภายในระบบ");
    return json(pnlFor(parsed.data, today(), pnlMode));
  }),
  http.get("*/api/pnl/items", ({ request }) => {
    const parsed = PnlQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    return json(pnlItemsFor(parsed.data, itemsMode));
  }),
];

export const financeHandlers = [...expenseHandlers, ...categoryHandlers, ...recurringHandlers, ...pnlHandlers];
