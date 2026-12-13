import type { Pnl, PnlFigures } from "@bar/contracts";
import { costOfSales } from "./pnl-view";

// BRIEF-135 AC 1, 8 · P-9: the statement in R3 order; three groups that start closed (CD-22 Screen.dc.html:135-160).

export type GroupKey = "cost" | "income" | "expense";

export interface StatementRow {
  kind: "row";
  key: string;
  label: string;
  indented?: boolean;
  strong?: boolean;
  /** A cost: a rise is bad news. */
  cost?: boolean;
  current: string;
  previous: string;
  group?: GroupKey;
  /** The group's number of sub-lines. */
  count?: number;
  hint?: string;
  link?: { href: string; text: string };
}

export type StatementEntry = StatementRow | { kind: "note"; key: string; text: string };

const lines = (count: number) => `${count.toLocaleString("en-US")} บรรทัด`;

const row = (key: string, label: string, current: string, previous: string, rest: Partial<StatementRow> = {}): StatementRow => ({
  kind: "row",
  key,
  label,
  current,
  previous,
  ...rest,
});

function costRows({ current, previous }: Pnl): StatementEntry[] {
  const sub = (key: "costSold" | "comps" | "waste" | "loss", label: string, rest: Partial<StatementRow>) =>
    row(key, label, current[key], previous[key], { indented: true, cost: true, ...rest });
  const { soldLines, compLines, wasteLines, returnedLines } = current.buckets;
  return [
    sub("costSold", "ต้นทุนขาย (ขาย)", { hint: lines(soldLines) }),
    sub("comps", "คอมพ์ (ราคาทุน)", { hint: `${lines(compLines)} · ไม่นับรายได้` }),
    sub("waste", "ของเสีย (ราคาทุน)", { hint: `${lines(wasteLines)} · ยกเลิกหลังเสิร์ฟ` }),
    sub("loss", "สูญหาย (ราคาทุน)", { link: { href: "/pos/stock/loss", text: "ดูหน้าสูญหาย ›" } }),
    { kind: "note", key: "returned", text: `ยกเลิกก่อนทำ ${lines(returnedLines)} — ไม่มีต้นทุน · ไม่นับในรายได้` },
  ];
}

/** `expenses.byCategory` in API order; a category the previous span had nothing in shows ฿0.00 (P-10). */
function categoryRows({ from, current, previous }: Pnl): StatementRow[] {
  const link = { href: `/pos/reports/pnl/expenses?month=${from.slice(0, 7)}`, text: "ดูรายการ ›" };
  return current.expenses.byCategory.map((category) => {
    const before = previous.expenses.byCategory.find((entry) => entry.categoryId === category.categoryId);
    const label = category.deleted ? `${category.name} (ลบแล้ว)` : category.name;
    return row(category.categoryId, label, category.amount, before ? before.amount : "0.00", { indented: true, cost: true, link });
  });
}

const some = (pick: (figures: PnlFigures) => string, pnl: Pnl) =>
  [pnl.current, pnl.previous].some((figures) => Number(pick(figures)) !== 0);

export function statementEntries(pnl: Pnl, open: ReadonlySet<GroupKey>): StatementEntry[] {
  const { current, previous, period } = pnl;
  const day = period === "day";
  const entries: StatementEntry[] = [
    row("revenue", "รายได้", current.revenue, previous.revenue, { strong: true }),
    row("costs", "หัก ต้นทุนขาย", costOfSales(current), costOfSales(previous), { group: "cost", count: 4, cost: true }),
    ...(open.has("cost") ? costRows(pnl) : []),
    row("gross", "กำไรขั้นต้น", current.grossProfit, previous.grossProfit, { strong: true }),
  ];
  // P-9: other income is the total only until F③, so its group has no sub-lines.
  if (!day || some((figures) => figures.otherIncome.total, pnl)) {
    entries.push(row("income", "บวก รายได้อื่น", current.otherIncome.total, previous.otherIncome.total, { group: "income" }));
  }
  if (!day || some((figures) => figures.expenses.total, pnl)) {
    const categories = categoryRows(pnl);
    const count = categories.length > 0 ? categories.length : undefined;
    entries.push(row("expenses", "หัก ค่าใช้จ่าย", current.expenses.total, previous.expenses.total, { group: "expense", count, cost: true }));
    if (open.has("expense")) entries.push(...categories);
  }
  if (day) {
    entries.push({ kind: "note", key: "monthly", text: "ค่าใช้จ่ายรายเดือน (ค่าเช่า ฯลฯ) ดูในมุมมองเดือน · มุมมองวันไม่มีกำไรสุทธิ" });
  } else if (current.netProfit !== undefined && previous.netProfit !== undefined) {
    entries.push(row("net", "กำไรสุทธิ", current.netProfit, previous.netProfit, { strong: true }));
  }
  return entries;
}
