import type { InventoryItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { draftOfItem, emptyStockDraft, validateEdit, validateNew, type StockDraft } from "./draft";

const bulleit = (): StockDraft => ({
  ...emptyStockDraft(),
  name: "Bulleit Bourbon",
  containerName: "ขวด",
  containerSize: "700",
  openingContainers: "4",
  openingRest: "0",
  openingCost: "900.00",
  threshold: "2",
  purchaseUnit: "ลัง",
  perPurchase: "6",
});

const jameson: InventoryItem = {
  id: "a0000000-0000-4000-8000-000000000001",
  name: "Jameson",
  category: "A",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  quantityOnHand: "1120.000",
  lowStockThreshold: "1000.000",
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
  averageCost: "1.5000",
  isActive: true,
  status: "low",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

describe("validateNew (P-6, P-7)", () => {
  it("sends base units: containers × size, cost per base unit", () => {
    expect(validateNew(bulleit())).toEqual({
      ok: true,
      payload: {
        name: "Bulleit Bourbon",
        category: "A",
        unit: "ml",
        containerName: "ขวด",
        containerSize: "700",
        openingQty: "2800",
        openingUnitCost: "1.2857",
        lowStockThreshold: "1400",
        auto86Enabled: true,
        purchaseUnit: "ลัง",
        unitsPerPurchase: "4200",
      },
    });
  });

  it("no opening → no opening fields", () => {
    const result = validateNew({ ...bulleit(), openingContainers: "", openingRest: "", openingCost: "" });
    expect(result.ok && "openingQty" in result.payload).toBe(false);
  });

  it("opening without cost, container without size and an empty name are field errors", () => {
    const noCost = validateNew({ ...bulleit(), openingCost: "" });
    expect(noCost).toMatchObject({ ok: false, errors: { openingUnitCost: "กรุณากรอกต้นทุนของยอดยกมา" } });
    const noSize = validateNew({ ...bulleit(), containerSize: "", openingContainers: "" , openingCost: "" });
    expect(noSize).toMatchObject({ ok: false, errors: { containerSize: "ต้องกรอกชื่อภาชนะพร้อมขนาด" } });
    expect(validateNew({ ...bulleit(), name: " " })).toMatchObject({ ok: false, errors: { name: "กรุณากรอกชื่อรายการ" } });
  });

  it("category C drops warning, auto-86 and opening", () => {
    const result = validateNew({ ...bulleit(), category: "C", unit: "piece", hasContainer: false });
    expect(result).toMatchObject({ ok: true, payload: { lowStockThreshold: null, auto86Enabled: false } });
    expect(result.ok && "openingQty" in result.payload).toBe(false);
  });

  it("without a container amounts are base units", () => {
    const result = validateNew({ ...bulleit(), hasContainer: false, openingContainers: "450", openingRest: "", openingCost: "0.1", threshold: "200", perPurchase: "" , purchaseUnit: "" });
    expect(result).toMatchObject({ ok: true, payload: { containerName: null, containerSize: null, openingQty: "450", openingUnitCost: "0.1", lowStockThreshold: "200" } });
  });
});

describe("validateEdit", () => {
  it("shows containers and keeps an untouched amount exactly as stored", () => {
    const initial = draftOfItem(jameson);
    expect(initial.threshold).toBe("1.429");
    expect(validateEdit(initial, initial, jameson)).toMatchObject({ ok: true, payload: { lowStockThreshold: "1000.000", containerSize: "700" } });
  });

  it("a changed amount converts from containers", () => {
    const initial = draftOfItem(jameson);
    expect(validateEdit({ ...initial, threshold: "1" }, initial, jameson)).toMatchObject({ ok: true, payload: { lowStockThreshold: "700" } });
  });
});
