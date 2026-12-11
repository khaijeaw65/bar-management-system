import type { MenuItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { emptyDraft, type MenuDraft } from "./draft";
import { changedVariants, recipeErrors, requestOf, savedVariantId, type RecipeDraft, type RecipeLineDraft } from "./recipe";

const gin = (quantity: string): RecipeLineDraft => ({
  inventoryItemId: "a0000000-0000-4000-8000-000000000002",
  name: "Gin",
  category: "A",
  unit: "ml",
  quantity,
  isActive: true,
});
const lime: RecipeLineDraft = { ...gin("1"), inventoryItemId: "a0000000-0000-4000-8000-000000000004", name: "มะนาว", category: "C" };

function menu(variants: MenuDraft["variants"]): MenuDraft {
  return { ...emptyDraft(), variants };
}

describe("recipeErrors (P-9, P-10)", () => {
  it("qty must be > 0 with at most 3 decimals; C lines have no qty", () => {
    const draft = menu([{ key: "v1", id: "v1", name: "ปกติ", price: "180" }]);
    expect(recipeErrors(draft, { v1: [gin("0"), lime] })).toEqual({ "recipe.v1.a0000000-0000-4000-8000-000000000002": "ใส่มากกว่า 0" });
    expect(recipeErrors(draft, { v1: [gin("")] })).toHaveProperty(["recipe.v1.a0000000-0000-4000-8000-000000000002"], "ใส่มากกว่า 0");
    expect(recipeErrors(draft, { v1: [gin("1.2345")] })).toHaveProperty(
      ["recipe.v1.a0000000-0000-4000-8000-000000000002"],
      "ใส่ตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง",
    );
    expect(recipeErrors(draft, { v1: [gin("30")] })).toEqual({});
  });

  it("two options with one trimmed name, one of them new with lines, block both names", () => {
    const draft = menu([
      { key: "k1", name: "ปกติ", price: "180" },
      { key: "k2", name: " ปกติ ", price: "200" },
    ]);
    expect(recipeErrors(draft, { k1: [gin("30")] })).toEqual({ "variant.k1.name": "ชื่อตัวเลือกซ้ำ", "variant.k2.name": "ชื่อตัวเลือกซ้ำ" });
    expect(recipeErrors(draft, {})).toEqual({});
  });
});

describe("changedVariants and the PUT body", () => {
  it("only changed existing options and new options with lines, in form order", () => {
    const draft = menu([
      { key: "a", id: "a", name: "ปกติ", price: "180" },
      { key: "b", id: "b", name: "ใหญ่", price: "240" },
      { key: "c", name: "ดับเบิล", price: "260" },
      { key: "d", name: "ทดลอง", price: "100" },
    ]);
    const base: RecipeDraft = { a: [gin("45")], b: [] };
    const now: RecipeDraft = { a: [gin("45.0")], b: [gin("60")], c: [gin("30")], d: [] };
    expect(changedVariants(draft, base, now).map((variant) => variant.key)).toEqual(["b", "c"]);
    expect(requestOf([gin("60"), lime])).toEqual({
      lines: [
        { inventoryItemId: gin("").inventoryItemId, quantity: "60" },
        { inventoryItemId: lime.inventoryItemId, quantity: "1" },
      ],
    });
  });
});

describe("savedVariantId (P-10)", () => {
  const draft = menu([
    { key: "a", id: "old", name: "ปกติ", price: "180" },
    { key: "b", name: " ดับเบิล ", price: "260" },
    { key: "c", name: "ทดลอง", price: "100" },
  ]);
  const saved: Pick<MenuItem, "variants"> = {
    variants: [
      { id: "old", name: "ปกติ", price: "180.00", isAvailable: true, modifierGroups: [] },
      { id: "gone", name: "ดับเบิล", price: "260.00", isAvailable: false, modifierGroups: [] },
      { id: "new", name: "ดับเบิล", price: "260.00", isAvailable: true, modifierGroups: [] },
    ],
  };

  it("keeps an existing id and matches a new option by trimmed name among active, unknown options", () => {
    expect(savedVariantId(draft.variants[0]!, saved, draft)).toBe("old");
    expect(savedVariantId(draft.variants[1]!, saved, draft)).toBe("new");
    expect(savedVariantId(draft.variants[2]!, saved, draft)).toBeNull();
  });
});
