import { describe, expect, it } from "vitest";
import { multiplyQty, prefillPrice } from "./money";
import { basePerPurchase, containersPerPurchase } from "./units";

// BRIEF-110 AC 5, AC 6 · DR-054 A: unitsPerPurchase is base units per purchase unit.
const CASE = { unitsPerPurchase: "8400.000", containerSize: "700.000" };

describe("purchase units (DR-054 A)", () => {
  it("1 ลัง of 8400 ml in ขวด 700 is 12 ขวด, and adds 8400 base units", () => {
    expect(containersPerPurchase(CASE)).toBe("12");
    expect(basePerPurchase(CASE)).toBe("8400.000");
  });

  it("PO editor: 2 ลัง → = 24 ขวด", () => {
    const per = containersPerPurchase(CASE);
    if (per === null) throw new Error("a ลัง line has containers per purchase unit");
    expect(multiplyQty("2", per)).toBe("24");
  });

  it("no container → base units; no purchase unit → null (no meta line)", () => {
    expect(containersPerPurchase({ unitsPerPurchase: "1000.000", containerSize: null })).toBe("1000");
    expect(containersPerPurchase({ unitsPerPurchase: null, containerSize: "700.000" })).toBeNull();
    expect(basePerPurchase({ unitsPerPurchase: null, containerSize: "700.000" })).toBe("700.000");
    expect(basePerPurchase({ unitsPerPurchase: null, containerSize: null })).toBe("1");
  });

  it("rounds a partial container half up to 3 dp", () => {
    expect(containersPerPurchase({ unitsPerPurchase: "1000.000", containerSize: "750.000" })).toBe("1.333");
    expect(containersPerPurchase({ unitsPerPurchase: "5.000", containerSize: "3.000" })).toBe("1.667");
  });

  it("AC 6: PO prefill for averageCost 1.0000 per ml is 8400.00 per ลัง", () => {
    expect(prefillPrice({ averageCost: "1.0000", ...CASE })).toBe("8400.00");
  });
});
