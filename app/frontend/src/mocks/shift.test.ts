import {
  CurrentShiftSchema,
  InventoryItemListSchema,
  ShiftAlreadyOpenDataSchema,
  ShiftDetailSchema,
  ShiftListSchema,
} from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { getInventoryItems } from "@/lib/api/inventory";
import { ApiError } from "@/lib/api/errors";
import { getVenue } from "@/lib/api/venue";
import {
  checkPayment,
  closeShift,
  getCurrentShift,
  getShift,
  getShifts,
  openShift,
  reviewShift,
  sendRestockChecklist,
} from "@/lib/api/shifts";
import {
  fixtureCurrent,
  fixtureInventory,
  HISTORY_IDS,
  historyDetail,
  historyFixture,
  SHIFT_ITEM,
  SHIFT_PAY,
  type ShiftMockKind,
} from "./shift-fixture";
import { shiftMockControls, venueFlagMockControls } from "./shift";

function preset(...kinds: ShiftMockKind[]) {
  for (const kind of kinds) shiftMockControls.control({ kind });
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error("expected an ApiError");
  return error;
}

describe("shift mocks (BRIEF-130 P-5)", () => {
  it("every fixture matches the contract", () => {
    const all = new Set<ShiftMockKind>(["longText"]);
    for (const kinds of [new Set<ShiftMockKind>(), all, new Set<ShiftMockKind>(["noManual", "noTabs", "noLowStock"])]) {
      expect(CurrentShiftSchema.safeParse(fixtureCurrent(kinds)).success).toBe(true);
      expect(InventoryItemListSchema.safeParse(fixtureInventory(kinds)).success).toBe(true);
    }
  });

  it("answers 409 NO_OPEN_SHIFT by default, so unit tests without a control stay green", async () => {
    expect((await rejection(getCurrentShift())).code).toBe("NO_OPEN_SHIFT");
    expect((await getVenue()).shiftCloseEnabled).toBe(false);
  });

  it("serves the open fixture and the shift's inventory while open", async () => {
    preset("state-open");
    const current = await getCurrentShift();
    expect(current.summary.total).toBe("20200.00");
    expect(current.openTabs.map((tab) => tab.tableLabel)).toEqual(["T4", "T7"]);
    const items = await getInventoryItems();
    expect(items.map((item) => item.id)).toContain(SHIFT_ITEM.lime);
  });

  it("a tick updates the live list and the unchecked count", async () => {
    preset("state-open");
    const ticked = await checkPayment(SHIFT_PAY.T3);
    expect(ticked.checked?.byName).toBe("Beam");
    expect((await getCurrentShift()).summary.manualUnchecked).toBe(1);
  });

  it("open conflict carries the details and the shift is then open", async () => {
    preset("state-none", "openConflict");
    const error = await rejection(openShift({}));
    expect(error.code).toBe("SHIFT_ALREADY_OPEN");
    expect(ShiftAlreadyOpenDataSchema.parse(error.data).details.openedByName).toBe("ต้น");
    expect((await getCurrentShift()).shift.status).toBe("open");
  });

  it("a send answered NO_OPEN_SHIFT closes the mock shift", async () => {
    preset("state-open", "sendNoShift");
    expect((await rejection(sendRestockChecklist([SHIFT_ITEM.jimBeam]))).code).toBe("NO_OPEN_SHIFT");
    expect((await rejection(getCurrentShift())).code).toBe("NO_OPEN_SHIFT");
  });

  it("close returns the detail with the open-tab count and leaves no open shift", async () => {
    preset("state-open");
    const closed = await closeShift();
    expect(closed.shift.status).toBe("closed");
    expect(closed.openTabCount).toBe(2);
    expect((await rejection(getCurrentShift())).code).toBe("NO_OPEN_SHIFT");
  });

  it("the venue flag follows the control", async () => {
    venueFlagMockControls.set({ shiftCloseEnabled: true });
    expect((await getVenue()).shiftCloseEnabled).toBe(true);
  });
});

describe("shift history mocks (BRIEF-133 P-5)", () => {
  it("every history fixture matches the contract", () => {
    const entries = historyFixture();
    expect(ShiftListSchema.safeParse({ items: entries.map((entry) => entry.item) }).success).toBe(true);
    for (const entry of entries) expect(ShiftDetailSchema.safeParse(historyDetail(entry)).success).toBe(true);
  });

  it("lists the range newest first, the open shift included (the page drops it)", async () => {
    const list = await getShifts("2026-11-11", "2026-12-10");
    expect(list.items.map((item) => item.id)).toEqual([
      HISTORY_IDS.open,
      HISTORY_IDS.d9,
      HISTORY_IDS.d8,
      HISTORY_IDS.d7,
      HISTORY_IDS.d6,
      HISTORY_IDS.d5,
    ]);
    expect((await getShifts("2026-12-07", "2026-12-08")).items.map((item) => item.id)).toEqual([HISTORY_IDS.d8, HISTORY_IDS.d7]);
  });

  it("empty and error controls", async () => {
    preset("historyEmpty");
    expect((await getShifts("2026-11-11", "2026-12-10")).items).toEqual([]);
    preset("historyError");
    expect((await rejection(getShifts("2026-11-11", "2026-12-10"))).status).toBe(500);
  });

  it("detail: the 9 ธ.ค. summary; 404 for an unknown id and under detailNotFound; 500 under detailError", async () => {
    const detail = await getShift(HISTORY_IDS.d9);
    expect(detail).toMatchObject({ openTabCount: 2, summary: { total: "20200.00", manualUnchecked: 1 } });
    expect(detail.handConfirmed.map((row) => [row.tableLabel, row.checked?.byName ?? null])).toEqual([
      ["T3", "Beam"],
      ["T9", null],
    ]);
    expect((await rejection(getShift("5e000000-0000-4000-8000-0000000000ff"))).status).toBe(404);
    preset("detailNotFound");
    expect((await rejection(getShift(HISTORY_IDS.d9))).code).toBe("NOT_FOUND");
    preset("detailError");
    expect((await rejection(getShift(HISTORY_IDS.d9))).status).toBe(500);
  });

  it("review: first wins, the note is kept, the open shift is refused", async () => {
    const first = await reviewShift(HISTORY_IDS.d9, { note: "ถามแนนแล้ว" });
    expect(first).toMatchObject({ reviewedByName: "เจ้าของร้าน", note: "ถามแนนแล้ว" });
    const again = await reviewShift(HISTORY_IDS.d9, {});
    expect(again).toEqual(first);
    expect((await getShift(HISTORY_IDS.d9)).shift.reviewedAt).toBe(first.reviewedAt);
    expect((await rejection(reviewShift(HISTORY_IDS.open, {}))).code).toBe("SHIFT_NOT_CLOSED");
  });

  it("review control reviewError: 500", async () => {
    preset("reviewError");
    expect((await rejection(reviewShift(HISTORY_IDS.d7, {}))).status).toBe(500);
  });

  it("review control reviewNotClosed: 409 SHIFT_NOT_CLOSED", async () => {
    preset("reviewNotClosed");
    expect((await rejection(reviewShift(HISTORY_IDS.d7, {}))).code).toBe("SHIFT_NOT_CLOSED");
  });
});
