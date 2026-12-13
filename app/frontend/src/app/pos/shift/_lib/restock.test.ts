import { describe, expect, it } from "vitest";
import { fixtureInventory, SHIFT_ITEM } from "@/mocks/shift-fixture";
import { lowItems, quantityText, searchItems, statusWord } from "./restock";

const items = fixtureInventory(new Set());

describe("③ rules (P-3, P-10)", () => {
  it("low list = low / out, never category C, in API order", () => {
    expect(lowItems(items).map((item) => item.name)).toEqual(["Bulleit Bourbon", "Jim Beam"]);
  });

  it("quantity text and status word", () => {
    const [bulleit, jimBeam] = lowItems(items);
    expect(bulleit && quantityText(bulleit)).toBe("เหลือ 1 ขวด + 100 ml");
    expect(jimBeam && quantityText(jimBeam)).toBe("เหลือ 0 ขวด");
    expect(jimBeam && statusWord(jimBeam)).toBe("หมด");
  });

  it("search is a case-insensitive substring over the list, without shown rows", () => {
    expect(searchItems(items, "aper", new Set()).map((item) => item.id)).toEqual([SHIFT_ITEM.aperol]);
    expect(searchItems(items, "  ", new Set())).toEqual([]);
    expect(searchItems(items, "b", new Set([SHIFT_ITEM.bulleit])).map((item) => item.name)).toEqual(["Jim Beam"]);
  });
});
