import { describe, expect, it } from "vitest";
import type { InventoryItem } from "@bar/contracts";
import { costPerDrink } from "./cost";
import { baseToTyped, formatStock, trimQuantity } from "./quantity";
import { costPerBase, openingToBase, typedToBase } from "./units";

type Shape = Pick<InventoryItem, "category" | "unit" | "containerName" | "containerSize" | "quantityOnHand">;
const bottle = (quantityOnHand: string): Shape => ({
  category: "A",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  quantityOnHand,
});

describe("formatStock (P-5)", () => {
  it("shows containers and the remainder in the base unit", () => {
    expect(formatStock(bottle("1120.000"))).toBe("1 ขวด + 420 ml");
    expect(formatStock(bottle("2800.000"))).toBe("4 ขวด");
    expect(formatStock(bottle("0.000"))).toBe("0 ขวด");
    expect(formatStock(bottle("350.500"))).toBe("0 ขวด + 350.5 ml");
  });

  it("without a container shows the base unit; C shows a dash; negative stays in the base unit", () => {
    expect(formatStock({ ...bottle("450.000"), containerName: null, containerSize: null })).toBe("450 ml");
    expect(formatStock({ ...bottle("40.000"), unit: "piece", containerName: null, containerSize: null })).toBe("40 ชิ้น");
    expect(formatStock({ ...bottle("3.000"), unit: "portion", containerName: null, containerSize: null })).toBe("3 ที่");
    expect(formatStock({ ...bottle("0.000"), category: "C" })).toBe("—");
    expect(formatStock(bottle("-30.000"))).toBe("-30 ml");
  });

  it("trims trailing zeros", () => {
    expect(trimQuantity("420.000")).toBe("420");
    expect(trimQuantity("1.500")).toBe("1.5");
  });
});

describe("unit conversions (P-6)", () => {
  it("containers → base units, rounded to 3 decimals", () => {
    expect(typedToBase("2", "700.000")).toBe("1400");
    expect(typedToBase("6", "700")).toBe("4200");
    expect(typedToBase("1.0005", "700")).toBeNull();
    expect(typedToBase("0.3333", null)).toBeNull();
    expect(typedToBase("0.333", "700")).toBe("233.1");
    expect(typedToBase("15", null)).toBe("15");
    expect(typedToBase("abc", "700")).toBeNull();
  });

  it("opening = containers × size + the opened rest", () => {
    expect(openingToBase("4", "0", "700")).toBe("2800");
    expect(openingToBase("1", "420", "700")).toBe("1120");
    expect(openingToBase("", "", "700")).toBe("0");
    expect(openingToBase("40", "", null)).toBe("40");
  });

  it("cost per container → cost per base unit, ROUND(…, 4) half up", () => {
    expect(costPerBase("900.00", "700")).toBe("1.2857");
    expect(costPerBase("700", "700.000")).toBe("1");
    expect(costPerBase("15", null)).toBe("15");
    expect(costPerBase("1", "3")).toBe("0.3333");
    expect(costPerBase("2", "3")).toBe("0.6667");
  });

  it("base units → containers for the edit form", () => {
    expect(baseToTyped("1400.000", "700.000")).toBe("2");
    expect(baseToTyped("1000.000", "700.000")).toBe("1.429");
    expect(baseToTyped("200.000", null)).toBe("200");
  });
});

describe("costPerDrink (P-11)", () => {
  it("sums cost × quantity over costed lines, half up, with the % of the price", () => {
    const lines = [
      { quantity: "45.000", averageCost: "1.5000" },
      { quantity: "20.000", averageCost: "0.1000" },
      { quantity: "1.000", averageCost: null },
    ];
    expect(costPerDrink(lines, "180.00")).toEqual({ cost: "69.50", percent: 39 });
  });

  it("no % at price 0; no costed line → null", () => {
    expect(costPerDrink([{ quantity: "30", averageCost: "1.0000" }], "0.00")).toEqual({ cost: "30.00", percent: null });
    expect(costPerDrink([{ quantity: "1", averageCost: null }], "180.00")).toBeNull();
    expect(costPerDrink([], "180.00")).toBeNull();
  });

  it("rounds half up at the satang", () => {
    expect(costPerDrink([{ quantity: "1", averageCost: "0.0050" }], "10.00")).toEqual({ cost: "0.01", percent: 0 });
    expect(costPerDrink([{ quantity: "1", averageCost: "0.0049" }], "10.00")).toEqual({ cost: "0.00", percent: 0 });
  });
});
