import type { CurrentShift, HandConfirmedItem, OpenTab, Shift, ShiftDetail, ShiftListItem, ShiftSummary, StockListItem } from "@bar/contracts";

// BRIEF-130 §6 mock fixture (as CD-19 renderVals): shift opened 2026-12-09 18:00 Bangkok by Beam; clock 02:04.
export type ShiftMockKind =
  | "state-none"
  | "state-open"
  | "delay"
  | "error"
  | "openConflict"
  | "openError"
  | "tickError"
  | "tickNoShift"
  | "noManual"
  | "inventoryError"
  | "sendError"
  | "sendNoShift"
  | "noLowStock"
  | "closeError"
  | "closeNoShift"
  | "longText"
  // Builder's choice beyond P-5: the clean ④ (·7) needs a shift with no open tabs.
  | "noTabs"
  // BRIEF-133 P-5: the back-office history, summary and review.
  | "history-ok"
  | "historyEmpty"
  | "historyError"
  | "detailNotFound"
  | "detailError"
  | "reviewError"
  | "reviewNotClosed";

export const SHIFT_ID = "5a000000-0000-4000-8000-000000000001";
export const SHIFT_PAY = { T3: "5b000000-0000-4000-8000-000000000003", T9: "5b000000-0000-4000-8000-000000000009" };
export const SHIFT_ITEM = {
  jimBeam: "5c000000-0000-4000-8000-000000000001",
  bulleit: "5c000000-0000-4000-8000-000000000002",
  aperol: "5c000000-0000-4000-8000-000000000003",
  lime: "5c000000-0000-4000-8000-000000000004",
};
export const OPENED_AT = "2026-12-09T11:00:00.000Z";
export const CONFLICT_DETAILS = { shiftId: SHIFT_ID, openedByName: "ต้น", openedAt: OPENED_AT };

const LONG_WHO = "ณัฐวัฒน์ จิรกุลประดิษฐ์";
const LONG_REASON = "สลิปอ่านไม่ได้เพราะรูปเบลอและสะท้อนแสง ลูกค้าโอนจากแอปธนาคารต่างประเทศ";
const LONG_ITEM = "Johnnie Walker Blue Label Limited Edition 700 ml";
const STAMP = "2026-12-01T03:00:00.000Z";

export function fixtureShift(): Shift {
  return {
    id: SHIFT_ID,
    businessDate: "2026-12-09",
    windowStart: OPENED_AT,
    openedAt: OPENED_AT,
    openedByName: "Beam",
    closedAt: null,
    closedByName: null,
    reviewedAt: null,
    reviewedByName: null,
    note: null,
    status: "open",
  };
}

function handConfirmed(long: boolean): HandConfirmedItem[] {
  const row = (paymentId: string, tableLabel: string, who: string, at: string, reason: string): HandConfirmedItem => ({
    paymentId,
    tableLabel,
    amount: "600.00",
    confirmedByName: who,
    confirmedAt: at,
    reason,
    note: null,
    checked: null,
  });
  return [
    row(SHIFT_PAY.T3, "T3", long ? LONG_WHO : "ต้น", "2026-12-09T16:40:00.000Z", long ? LONG_REASON : "สลิปอ่านไม่ได้"),
    row(SHIFT_PAY.T9, "T9", "แนน", "2026-12-09T17:12:00.000Z", "ระบบตรวจสลิปล่มชั่วคราว"),
  ];
}

const OPEN_TABS: OpenTab[] = [
  { visitId: "5d000000-0000-4000-8000-000000000004", tableLabel: "T4", openedAt: "2026-12-09T15:10:00.000Z" },
  { visitId: "5d000000-0000-4000-8000-000000000007", tableLabel: "T7", openedAt: "2026-12-09T16:05:00.000Z" },
];

export function fixtureCurrent(kinds: ReadonlySet<ShiftMockKind>): CurrentShift {
  const manual = kinds.has("noManual") ? [] : handConfirmed(kinds.has("longText"));
  return {
    shift: fixtureShift(),
    summary: {
      transferVerified: "18400.00",
      transferManual: manual.length ? "1200.00" : "0.00",
      cash: "600.00",
      total: manual.length ? "20200.00" : "19000.00",
      manualCount: manual.length,
      manualUnchecked: manual.length,
    },
    handConfirmed: manual,
    openTabs: kinds.has("noTabs") ? [] : OPEN_TABS,
  };
}

/** A shift just opened by the mock POST /shifts: zero totals, nothing yet. */
export function freshCurrent(shift: Shift): CurrentShift {
  return {
    shift,
    summary: { transferVerified: "0.00", transferManual: "0.00", cash: "0.00", total: "0.00", manualCount: 0, manualUnchecked: 0 },
    handConfirmed: [],
    openTabs: [],
  };
}

function bottle(id: string, name: string, quantityOnHand: string, status: StockListItem["status"]): StockListItem {
  return {
    id,
    name,
    category: "A",
    unit: "ml",
    containerName: "ขวด",
    containerSize: "700.000",
    quantityOnHand,
    lowStockThreshold: "700.000",
    auto86Enabled: false,
    purchaseUnit: null,
    unitsPerPurchase: null,
    isActive: true,
    status,
    createdAt: STAMP,
    updatedAt: STAMP,
    sinceOpen: null,
  };
}

/** GET /inventory/items while the mock shift is open, ordered by name as the API is. */
export function fixtureInventory(kinds: ReadonlySet<ShiftMockKind>): StockListItem[] {
  const noLow = kinds.has("noLowStock");
  const lime: StockListItem = {
    ...bottle(SHIFT_ITEM.lime, "มะนาว", "0.000", null),
    category: "C",
    unit: "piece",
    containerName: null,
    containerSize: null,
    lowStockThreshold: null,
  };
  return [
    bottle(SHIFT_ITEM.aperol, "Aperol", "2100.000", "ok"),
    bottle(SHIFT_ITEM.bulleit, "Bulleit Bourbon", noLow ? "2100.000" : "800.000", noLow ? "ok" : "low"),
    bottle(SHIFT_ITEM.jimBeam, kinds.has("longText") ? LONG_ITEM : "Jim Beam", noLow ? "2100.000" : "0.000", noLow ? "ok" : "out"),
    lime,
  ];
}

// ---------- BRIEF-133 §6: closed shifts as CD-19 histRows; clock 2026-12-10 09:20 Bangkok ----------

export const HISTORY_IDS = {
  d9: "5e000000-0000-4000-8000-000000000009",
  d8: "5e000000-0000-4000-8000-000000000008",
  d7: "5e000000-0000-4000-8000-000000000007",
  d6: "5e000000-0000-4000-8000-000000000006",
  d5: "5e000000-0000-4000-8000-000000000005",
  open: "5e000000-0000-4000-8000-000000000010",
};

interface HistoryEntry {
  item: ShiftListItem;
  handConfirmed: HandConfirmedItem[];
}

function summaryOf(transferVerified: string, transferManual: string, cash: string, total: string, manual: [number, number]): ShiftSummary {
  return { transferVerified, transferManual, cash, total, manualCount: manual[0], manualUnchecked: manual[1] };
}

function closedShift(id: string, day: string, who: string, closedAt: string, review: { at: string; by: string } | null): Shift {
  return {
    id,
    businessDate: `2026-12-${day}`,
    windowStart: `2026-12-${day}T11:00:00.000Z`,
    openedAt: `2026-12-${day}T11:00:00.000Z`,
    openedByName: who,
    closedAt,
    closedByName: who,
    reviewedAt: review?.at ?? null,
    reviewedByName: review?.by ?? null,
    note: null,
    status: "closed",
  };
}

function manualRow(paymentId: string, tableLabel: string, who: string, at: string, checked: HandConfirmedItem["checked"]): HandConfirmedItem {
  return { paymentId, tableLabel, amount: "600.00", confirmedByName: who, confirmedAt: at, reason: "สลิปอ่านไม่ได้", note: null, checked };
}

const OWNER_REVIEW = (at: string) => ({ at, by: "เจ้าของ" });

/** Newest first, as GET /shifts orders by opened_at. Counts: 5 closed · 2 not reviewed · 1 with unchecked (AC 6). */
export function historyFixture(): HistoryEntry[] {
  const entry = (shift: Shift, summary: ShiftSummary, openTabCount: number | null, handConfirmed: HandConfirmedItem[] = []) => ({
    item: { ...shift, summary, openTabCount },
    handConfirmed,
  });
  const d9Manual = [
    manualRow(SHIFT_PAY.T3, "T3", "ต้น", "2026-12-09T16:40:00.000Z", { byName: "Beam", at: "2026-12-09T19:01:00.000Z", note: null }),
    { ...manualRow(SHIFT_PAY.T9, "T9", "แนน", "2026-12-09T17:12:00.000Z", null), reason: "ระบบตรวจสลิปล่มชั่วคราว" },
  ];
  const d7Manual = [manualRow("5b000000-0000-4000-8000-000000000075", "T5", "Beam", "2026-12-07T15:00:00.000Z", { byName: "Beam", at: "2026-12-07T19:20:00.000Z", note: null })];
  return [
    entry(
      { ...fixtureShift(), id: HISTORY_IDS.open, businessDate: "2026-12-10", windowStart: "2026-12-10T02:00:00.000Z", openedAt: "2026-12-10T02:00:00.000Z" },
      summaryOf("0.00", "0.00", "0.00", "0.00", [0, 0]),
      null,
    ),
    entry(closedShift(HISTORY_IDS.d9, "09", "Beam", "2026-12-09T19:10:00.000Z", null), summaryOf("18400.00", "1200.00", "600.00", "20200.00", [2, 1]), 2, d9Manual),
    entry(
      closedShift(HISTORY_IDS.d8, "08", "แนน", "2026-12-08T18:40:00.000Z", OWNER_REVIEW("2026-12-09T02:14:00.000Z")),
      summaryOf("15600.00", "0.00", "1350.00", "16950.00", [0, 0]),
      1,
    ),
    entry(closedShift(HISTORY_IDS.d7, "07", "Beam", "2026-12-07T19:30:00.000Z", null), summaryOf("20000.00", "600.00", "1800.00", "22400.00", [1, 0]), 0, d7Manual),
    // Closed before the DR-065 column: no count (AC 9).
    entry(
      closedShift(HISTORY_IDS.d6, "06", "ต้น", "2026-12-06T18:15:00.000Z", OWNER_REVIEW("2026-12-07T03:00:00.000Z")),
      summaryOf("13000.00", "0.00", "1300.00", "14300.00", [0, 0]),
      null,
    ),
    entry(
      closedShift(HISTORY_IDS.d5, "05", "Beam", "2026-12-05T18:50:00.000Z", OWNER_REVIEW("2026-12-06T03:00:00.000Z")),
      summaryOf("16500.00", "0.00", "1600.00", "18100.00", [0, 0]),
      1,
    ),
  ];
}

export function historyDetail(entry: HistoryEntry): ShiftDetail {
  const { summary, openTabCount, ...shift } = entry.item;
  return { shift, summary, handConfirmed: entry.handConfirmed, openTabCount };
}
