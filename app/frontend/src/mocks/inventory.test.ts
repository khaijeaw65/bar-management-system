import { InventoryItemSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { archiveInventoryItem, getInventoryItems } from "@/lib/api/inventory";
import { getMenuItemRecipes, replaceVariantRecipe } from "@/lib/api/menu";
import { ApiError } from "@/lib/api/errors";
import { mockWrites, stockIds, stockSeed } from "./inventory";

const MOJITO = "22222222-2222-4222-8222-222222222222";
const SINGHA = "11111111-1111-4111-8111-111111111111";

describe("stock mocks (BRIEF-099 P-13)", () => {
  it("every stock fixture matches the contract", () => {
    for (const item of stockSeed) expect(InventoryItemSchema.safeParse(item).success).toBe(true);
  });

  it("lists active items by name with their status, through the real client", async () => {
    const list = await getInventoryItems();
    expect(list.map((item) => [item.name, item.status])).toEqual([
      ["Gin", "out"],
      ["Jameson", "low"],
      ["Syrup", "ok"],
      ["ปีกไก่", "ok"],
      ["มะนาว", null],
    ]);
  });

  it("reads a menu item's recipes with item details, archived lines flagged", async () => {
    const mojito = await getMenuItemRecipes(MOJITO);
    expect(mojito.variants.map((variant) => variant.lines.map((line) => line.name))).toEqual([
      ["Jameson", "Syrup", "มะนาว"],
      [],
    ]);
    const singha = await getMenuItemRecipes(SINGHA);
    expect(singha.variants[0]?.lines[0]).toMatchObject({ name: "Bulleit", isActive: false });
  });

  it("refuses adding an archived item and logs every write", async () => {
    await archiveInventoryItem(stockIds.gin);
    await expect(
      replaceVariantRecipe("55555555-5555-4555-8555-555555555555", { lines: [{ inventoryItemId: stockIds.gin, quantity: "30" }] }),
    ).rejects.toMatchObject({ code: "INVENTORY_ITEM_ARCHIVED" } satisfies Partial<ApiError>);
    expect(mockWrites().map((entry) => entry.method)).toEqual(["POST", "PUT"]);
  });
});
