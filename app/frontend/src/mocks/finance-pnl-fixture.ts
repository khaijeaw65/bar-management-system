import type { Pnl, PnlFigures, PnlItem, PnlPeriod, PnlQuery } from "@bar/contracts";
import { addDays } from "@/lib/utils/business-date";
import { categorySeed, financeIds } from "./finance-fixture";

// BRIEF-135 P-5 / P-6: the CD-22 board data (Screen.dc.html:100-107, :171). Whole baht here, "0.00" strings on the wire.

interface Board {
  revenue: number;
  costSold: number;
  comps: number;
  waste: number;
  loss: number;
  otherIncome: number;
  /** ค่าเช่า · ค่าแรง · ค่าน้ำค่าไฟ · ค่านักดนตรี · ค่าซ่อม · วัตถุดิบไม่นับสต็อก · อื่นๆ */
  expenses: readonly number[];
  /** sold · comp · waste · returned */
  lines: readonly [number, number, number, number];
}

const board = (
  [revenue, costSold, comps, waste, loss]: readonly [number, number, number, number, number],
  otherIncome: number,
  expenses: readonly number[],
  lines: Board["lines"],
): Board => ({ revenue, costSold, comps, waste, loss, otherIncome, expenses, lines });

const ZERO = board([0, 0, 0, 0, 0], 0, [], [0, 0, 0, 0]);
const NOVEMBER = board([412_000, 131_000, 4_200, 3_600, 6_200], 40_000, [25_000, 152_000, 18_400, 24_000, 3_500, 7_600, 15_000], [1_820, 34, 12, 21]);
const OCTOBER = board([389_500, 124_100, 3_900, 3_100, 7_400], 32_500, [25_000, 141_000, 17_900, 21_000, 0, 6_700, 15_000], [1_820, 34, 12, 21]);
const DECEMBER = board([118_400, 37_900, 1_300, 900, 0], 9_500, [25_000, 0, 0, 6_000, 0, 1_900, 3_890], [540, 11, 3, 6]);
const EARLY_NOVEMBER = board([121_000, 38_600, 1_200, 1_000, 1_900], 6_000, [25_000, 0, 0, 3_000, 0, 2_100, 3_890], [540, 11, 3, 6]);
const DEC_9 = board([13_800, 4_300, 120, 90, 0], 300, [0, 0, 0, 0, 0, 240], [64, 1, 1, 2]);
const DEC_2 = board([12_600, 4_000, 100, 120, 0], 0, [0, 0, 0, 0, 0, 240], [64, 1, 1, 2]);
const DEC_10 = board([9_200, 2_900, 80, 0, 0], 0, [0, 0, 0, 0, 0, 240], [64, 1, 0, 2]);
const DEC_3 = board([8_700, 2_800, 60, 40, 0], 0, [0, 0, 0, 0, 0, 180], [64, 1, 0, 2]);
// Y.exp[6] on the board is what makes the 12 months add up to ฿585,510.
const YEAR = board([4_390_000, 1_392_000, 44_100, 38_200, 61_300], 371_500, [275_000, 1_640_000, 201_000, 252_000, 31_000, 83_000, 158_390], [19_400, 362, 131, 240]);
const LAST_YEAR = board([4_012_000, 1_290_000, 41_000, 36_500, 66_800], 276_000, [275_000, 1_560_000, 190_000, 228_000, 24_000, 78_000, 60_000], [19_400, 362, 131, 240]);
const MONTHLY_NET = [48_000, 41_000, 55_000, 52_000, 46_000, 38_000, 44_000, 50_000, 42_000, 57_000, 61_500, 51_010];

interface Answer {
  current: Board;
  previous: Board;
}

const ANSWERS: Readonly<Record<string, Answer>> = {
  "month:2026-11": { current: NOVEMBER, previous: OCTOBER },
  "month:2026-12": { current: DECEMBER, previous: EARLY_NOVEMBER },
  "day:2026-12-09": { current: DEC_9, previous: DEC_2 },
  "day:2026-12-10": { current: DEC_10, previous: DEC_3 },
  "year:2026": { current: YEAR, previous: LAST_YEAR },
};
const NOTHING: Answer = { current: ZERO, previous: ZERO };

const KEY_LENGTH: Record<PnlPeriod, number> = { day: 10, month: 7, year: 4 };
const keyOf = ({ period, date }: PnlQuery) => `${period}:${date.slice(0, KEY_LENGTH[period])}`;
const money = (baht: number) => baht.toFixed(2);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const grossOf = (b: Board) => b.revenue - b.costSold - b.comps - b.waste - b.loss;

/** Largest first, then name — the real API's order (BRIEF-131 P-10); a category with no amount is absent. */
function byCategory(amounts: readonly number[]): PnlFigures["expenses"]["byCategory"] {
  const names = categorySeed();
  return amounts
    .map((amount, index) => ({ amount, name: names[index]?.name, categoryId: financeIds.cat(index + 1) }))
    .filter((entry): entry is { amount: number; name: string; categoryId: string } => entry.amount > 0 && entry.name !== undefined)
    .sort((left, right) => right.amount - left.amount || left.name.localeCompare(right.name, "th"))
    .map((entry) => ({ categoryId: entry.categoryId, name: entry.name, deleted: false, amount: money(entry.amount) }));
}

function figures(b: Board, period: PnlPeriod, linesWithoutCost: number): PnlFigures {
  const spent = sum(b.expenses);
  const [soldLines, compLines, wasteLines, returnedLines] = b.lines;
  return {
    revenue: money(b.revenue),
    costSold: money(b.costSold),
    comps: money(b.comps),
    waste: money(b.waste),
    loss: money(b.loss),
    grossProfit: money(grossOf(b)),
    otherIncome: { total: money(b.otherIncome), lines: [] },
    expenses: { total: money(spent), byCategory: byCategory(b.expenses) },
    ...(period === "day" ? {} : { netProfit: money(grossOf(b) + b.otherIncome - spent) }),
    buckets: { soldLines, compLines, wasteLines, returnedLines },
    linesWithoutCost,
  };
}

const lastDayOfMonth = (month: string) => addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, -1);

function periodSpan(period: PnlPeriod, date: string) {
  if (period === "day") return { from: date, to: date };
  if (period === "year") return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` };
  return { from: `${date.slice(0, 7)}-01`, to: lastDayOfMonth(date.slice(0, 7)) };
}

/** The span before (BRIEF-131 pnl-period.ts): a running month or year is compared only as far as today. */
function previousSpan({ period, date }: PnlQuery, today: string) {
  const span = periodSpan(period, date);
  if (period === "day") return periodSpan(period, addDays(date, -7));
  const earlier = periodSpan(period, addDays(span.from, -1));
  if (today < span.from || today > span.to) return earlier;
  if (period === "year") return { from: earlier.from, to: `${earlier.from.slice(0, 4)}-${today.slice(5)}` };
  return { from: earlier.from, to: `${earlier.from.slice(0, 8)}${today.slice(8)}` };
}

export function pnlFor(query: PnlQuery, today: string, mode: "noRecipe" | "empty" | null): Pnl {
  const answer = mode === "empty" ? NOTHING : (ANSWERS[keyOf(query)] ?? NOTHING);
  const span = periodSpan(query.period, query.date);
  const months = MONTHLY_NET.map((net, index) => {
    const amount = money(answer.current === ZERO ? 0 : net);
    return { month: `${query.date.slice(0, 4)}-${String(index + 1).padStart(2, "0")}`, revenue: amount, grossProfit: amount, netProfit: amount };
  });
  return {
    period: query.period,
    ...span,
    partial: span.from <= today && today <= span.to,
    current: figures(answer.current, query.period, mode === "noRecipe" ? 1 : 0),
    previous: { ...figures(answer.previous, query.period, 0), ...previousSpan(query, today) },
    ...(query.period === "year" ? { months } : {}),
  };
}

/* ---------- กำไรต่อเมนู (P-5) ---------- */

const BEER = "ซิงห์ (ขวด)";
const LONG_BEER = "ซิงห์ ขวดใหญ่ 620 ml (ขายเป็นขวด เสิร์ฟพร้อมน้ำแข็งและแก้ว)";

/** name, พ.ย. quantity, price, cost per glass (null = no recipe) — profit first, no-recipe last (the API's order). */
const ITEMS: ReadonlyArray<readonly [string, number, number, number | null]> = [
  ["Jameson Highball", 420, 220, 63.8],
  ["Jim Beam Highball", 380, 200, 55],
  ["Aperol Spritz", 160, 260, 88.4],
  ["Old Fashioned (Bulleit)", 140, 280, 98],
  ["Negroni", 110, 280, 112],
  [BEER, 300, 120, 62],
  ["หมูยอทอด", 90, 150, null],
];

/** The board's quantity factor per period: พ.ย. as drawn, this month, a day, the year. */
const SCALES: Readonly<Record<string, number>> = {
  "month:2026-11": 1,
  "month:2026-12": 0.33,
  "day:2026-12-09": 0.04,
  "day:2026-12-10": 0.04,
  "year:2026": 11,
};

export function pnlItemsFor(query: PnlQuery, mode: "empty" | "long" | null): PnlItem[] {
  const scale = SCALES[keyOf(query)];
  if (scale === undefined || mode === "empty") return [];
  return ITEMS.map(([name, sold, price, costPerUnit], index) => {
    const quantity = Math.round(sold * scale);
    const revenue = quantity * price;
    const cost = costPerUnit === null ? null : Math.round(quantity * costPerUnit * 100) / 100;
    return {
      menuItemId: `f4000000-0000-4000-8000-0000000000${String(index + 1).padStart(2, "0")}`,
      name: mode === "long" && name === BEER ? LONG_BEER : name,
      quantity,
      revenue: money(revenue),
      cost: cost === null ? null : money(cost),
      profit: cost === null ? null : money(revenue - cost),
      marginPct: cost === null ? null : (((revenue - cost) / revenue) * 100).toFixed(1),
      costPerUnit: costPerUnit === null ? null : money(costPerUnit),
      hasRecipe: costPerUnit !== null,
    };
  });
}
