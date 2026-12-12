import { describe, expect, it } from "vitest";
import { compareQty, isPositiveQty, lossPct, subtractQty, sumMoney, sumQty, timesQty, valueOf } from "./loss";

describe("loss maths (BRIEF-106 P-3 … P-5)", () => {
  it("adds and subtracts quantities without floats, trimmed", () => {
    expect(subtractQty("270.000", "40.000")).toBe("230");
    expect(sumQty(["680.000", "640.000", "510.000"])).toBe("1830");
    expect(sumQty(["0.1", "0.2"])).toBe("0.3");
    expect(timesQty(3, "700.000")).toBe("2100");
    expect(isPositiveQty("0.000")).toBe(false);
    expect(compareQty("200", "150.000")).toBe(1);
  });

  it("percent is whole and half up; no base → null", () => {
    expect(lossPct("230", "2100")).toBe(11); // 10.95
    expect(lossPct("60", "700")).toBe(9); // 8.57
    expect(lossPct("35", "700")).toBe(5); // 5.00
    expect(lossPct("3.5", "700")).toBe(1); // 0.5 → 1
    expect(lossPct("20", "0")).toBeNull();
  });

  it("value is qty × average cost in ฿, half up; no cost counts 0", () => {
    expect(valueOf("40", "1.5000")).toBe("60.00");
    expect(valueOf("1", "1.2857")).toBe("1.29");
    expect(valueOf("60", null)).toBe("0.00");
    expect(valueOf("60", undefined)).toBe("0.00");
    expect(sumMoney(["390.00", "30.00", "5.00", "0.00"])).toBe("425.00");
  });
});
