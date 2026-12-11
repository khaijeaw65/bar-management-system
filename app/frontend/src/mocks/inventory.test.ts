import { InventoryItemSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { archiveInventoryItem, getInventoryItems, openContainer, undoContainerOpen } from "@/lib/api/inventory";
import { getMenuItemRecipes, replaceVariantRecipe } from "@/lib/api/menu";
import { ApiError } from "@/lib/api/errors";
import { mockWrites, stockIds, stockMockControls, stockSeed } from "./inventory";
import { posMockControls } from "./handlers";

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

  it("BRIEF-102 P-11: lists sinceOpen, and hides the cost key from staff", async () => {
    const owner = await getInventoryItems();
    expect(owner.find((item) => item.name === "Jameson")).toMatchObject({ averageCost: "1.5000", sinceOpen: { used: "510.000", size: "700.000" } });
    expect(owner.find((item) => item.name === "Gin")?.sinceOpen).toBeNull();

    posMockControls.setRole("staff");
    const staff = await getInventoryItems();
    expect(staff.every((item) => !("averageCost" in item))).toBe(true);
  });

  it("BRIEF-102 P-11: an open resets the row, its undo puts it back, both logged", async () => {
    stockMockControls.control({ kind: "openResult", value: "over" });
    const opened = await openContainer(stockIds.jameson, "c0000000-0000-4000-8000-000000000001");
    expect(opened.previous).toMatchObject({ pct: "27.14", overThreshold: true });
    expect((await getInventoryItems()).find((item) => item.name === "Jameson")?.sinceOpen).toEqual({ used: "0.000", size: "700.000" });

    await undoContainerOpen(opened.id);
    expect((await getInventoryItems()).find((item) => item.name === "Jameson")?.sinceOpen).toEqual({ used: "510.000", size: "700.000" });
    expect(mockWrites().map((entry) => entry.method)).toEqual(["POST", "DELETE"]);
  });

  it("BRIEF-102 P-11: one-shot failures for the open and the undo", async () => {
    stockMockControls.control({ kind: "failOpenOnce", value: "INVENTORY_ITEM_ARCHIVED" });
    await expect(openContainer(stockIds.jameson, "c0000000-0000-4000-8000-000000000002")).rejects.toMatchObject({
      status: 409,
      code: "INVENTORY_ITEM_ARCHIVED",
    } satisfies Partial<ApiError>);
    const opened = await openContainer(stockIds.jameson, "c0000000-0000-4000-8000-000000000002");

    stockMockControls.control({ kind: "undoFailOnce", status: 409 });
    await expect(undoContainerOpen(opened.id)).rejects.toMatchObject({ status: 409, code: "UNDO_WINDOW_EXPIRED" } satisfies Partial<ApiError>);
  });
});
