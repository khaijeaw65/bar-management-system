import type { PnlItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { shownItems } from "./items-view";

const item = (name: string, marginPct: string | null): PnlItem => ({
  menuItemId: `00000000-0000-4000-8000-${String(name.length).padStart(12, "0")}`,
  name,
  quantity: 1,
  revenue: "10.00",
  cost: marginPct === null ? null : "5.00",
  profit: marginPct === null ? null : "5.00",
  marginPct,
  costPerUnit: marginPct === null ? null : "5.00",
  hasRecipe: marginPct !== null,
});

const rows = [item("Negroni", "60.0"), item("Jim Beam", "72.5"), item("หมูยอทอด", null), item("Aperol", "60.0")];

describe("กำไรต่อเมนู chips and sort (BRIEF-135 P-5)", () => {
  it("profit keeps the API's order; the chips filter on the recipe", () => {
    expect(shownItems(rows, "all", "profit").map((row) => row.name)).toEqual(["Negroni", "Jim Beam", "หมูยอทอด", "Aperol"]);
    expect(shownItems(rows, "with", "profit")).toHaveLength(3);
    expect(shownItems(rows, "without", "profit").map((row) => row.name)).toEqual(["หมูยอทอด"]);
  });

  it("margin % is high to low, ties by name, no recipe last — and never reorders the input", () => {
    expect(shownItems(rows, "all", "margin").map((row) => row.name)).toEqual(["Jim Beam", "Aperol", "Negroni", "หมูยอทอด"]);
    expect(rows[0]?.name).toBe("Negroni");
  });
});
