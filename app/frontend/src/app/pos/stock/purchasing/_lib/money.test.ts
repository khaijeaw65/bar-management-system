import { describe, expect, it } from "vitest";
import { compareQty, isPositiveQty, lineTotal, moneyInput, multiplyQty, prefillPrice, priceDelta, qtyInput, subtractQty, sumMoney, trimQty } from "./money";

describe("purchasing money maths (P-7)", () => {
  it("line totals round half up at 2 dp", () => {
    expect(lineTotal("1", "9480.00")).toBe("9480.00");
    expect(lineTotal("2.5", "0.01")).toBe("0.03");
    expect(lineTotal("0.333", "1.00")).toBe("0.33");
    expect(lineTotal("x", "1.00")).toBeNull();
  });

  it("stays exact past 2^53 (9-digit quantity × 10-digit price)", () => {
    expect(lineTotal("999999999", "9999999999.99")).toBe("9999999989990000000.01");
  });

  it("sums money", () => {
    expect(sumMoney(["9360.00", "16800.00"])).toBe("26160.00");
    expect(sumMoney([])).toBe("0.00");
  });

  it("contract inputs: qty without trailing zeros, money with 2 dp", () => {
    expect(qtyInput("2.500")).toBe("2.5");
    expect(qtyInput("1")).toBe("1");
    expect(qtyInput("abc")).toBeNull();
    expect(moneyInput("9480")).toBe("9480.00");
    expect(moneyInput("9,480.5")).toBe("9480.50");
    expect(moneyInput("1.234")).toBeNull();
  });

  it("P-5 prefill = averageCost × base units per purchase unit (DR-054 A: unitsPerPurchase ?? containerSize ?? 1)", () => {
    expect(prefillPrice({ averageCost: "1.5000", unitsPerPurchase: null, containerSize: "700.000" })).toBe("1050.00");
    expect(prefillPrice({ averageCost: "1.0000", unitsPerPurchase: "8400.000", containerSize: "700.000" })).toBe("8400.00");
    expect(prefillPrice({ averageCost: "0.1235", unitsPerPurchase: null, containerSize: null })).toBe("0.12");
    expect(prefillPrice({ averageCost: null, unitsPerPurchase: null, containerSize: null })).toBe("");
  });

  it("quantities: multiply, subtract, compare, trim, positive", () => {
    expect(multiplyQty("2", "12.000")).toBe("24");
    expect(subtractQty("1", "2")).toBe("-1");
    expect(compareQty("2", "1.000")).toBe(1);
    expect(compareQty("1", "1.000")).toBe(0);
    expect(trimQty("12.000")).toBe("12");
    expect(isPositiveQty("0")).toBe(false);
    expect(isPositiveQty("0.001")).toBe(true);
  });

  it("price delta against the expected price", () => {
    expect(priceDelta("9480.00", "9360.00")).toEqual({ sign: "+", amount: "120.00" });
    expect(priceDelta("9000", "9360.00")).toEqual({ sign: "−", amount: "360.00" });
    expect(priceDelta("9360.00", "9360.00")).toBeNull();
    expect(priceDelta("9360.00", null)).toBeNull();
  });
});
