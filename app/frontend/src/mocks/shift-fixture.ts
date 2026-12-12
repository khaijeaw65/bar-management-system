import type { CurrentShift, HandConfirmedItem, OpenTab, Shift, StockListItem } from "@bar/contracts";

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
  | "noTabs";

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
