import { CurrentShiftSchema, InventoryItemListSchema, ShiftAlreadyOpenDataSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { getInventoryItems } from "@/lib/api/inventory";
import { ApiError } from "@/lib/api/errors";
import { getVenue } from "@/lib/api/venue";
import { checkPayment, closeShift, getCurrentShift, openShift, sendRestockChecklist } from "@/lib/api/shifts";
import { fixtureCurrent, fixtureInventory, SHIFT_ITEM, SHIFT_PAY, type ShiftMockKind } from "./shift-fixture";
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

  it("close returns the detail and leaves no open shift", async () => {
    preset("state-open");
    expect((await closeShift()).shift.status).toBe("closed");
    expect((await rejection(getCurrentShift())).code).toBe("NO_OPEN_SHIFT");
  });

  it("the venue flag follows the control", async () => {
    venueFlagMockControls.set({ shiftCloseEnabled: true });
    expect((await getVenue()).shiftCloseEnabled).toBe(true);
  });
});
