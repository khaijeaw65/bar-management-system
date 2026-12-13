import { InventoryItemSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import {
  adjustStock,
  archiveInventoryItem,
  checkStockOverride,
  confirmCount,
  createStockOverride,
  getCurrentCount,
  getStockOverrides,
  getStockTransactions,
  putCurrentCount,
  submitCurrentCount,
  explainLoss,
  getInventoryItems,
  getItemLoss,
  getStockLoss,
  openContainer,
  undoContainerOpen,
} from "@/lib/api/inventory";
import { getMenuItemRecipes, getMenuItems, replaceVariantRecipe } from "@/lib/api/menu";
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

  it("sets on-hand stock through the quantity control and derives the status (BRIEF-126 P-6)", async () => {
    stockMockControls.control({ kind: "quantity", item: stockIds.jameson, value: "-20.000" });
    const jameson = (await getInventoryItems()).find((item) => item.id === stockIds.jameson);
    expect(jameson).toMatchObject({ quantityOnHand: "-20.000", status: "out" });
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

  it("BRIEF-106 P-9: the loss list is derived from the seed opens, sorted by value, through the real client", async () => {
    const list = await getStockLoss({});
    expect(list.items.map((row) => [row.name, row.unaccountedValue, row.overThreshold, row.soldBeyond])).toEqual([
      ["Jameson", "390.00", true, false],
      ["ปีกไก่", "30.00", false, false],
      ["Syrup", "5.00", false, false],
      ["Gin", "0.00", false, true],
    ]);
    expect(list.items[0]).toMatchObject({ opens: 3, used: "1830.000", missing: "270.000", explained: "40.000", unmetQty: "30.000" });
    expect((await getStockLoss({ flagged: "true" })).items.map((row) => row.name)).toEqual(["Jameson", "Gin"]);

    const detail = await getItemLoss(stockIds.jameson, {});
    expect(detail.opens.map((open) => open.used)).toEqual(["510.000", "640.000", "680.000"]);
    expect(detail.overrides).toHaveLength(1);
  });

  it("BRIEF-106 P-9: an explanation lands on its open, replays by key, and fails once on request", async () => {
    const [open] = (await getItemLoss(stockIds.jameson, {})).opens;
    if (!open) throw new Error("seed has no Jameson open");
    stockMockControls.control({ kind: "failExplainOnce", value: "network" });
    const key = "c0000000-0000-4000-8000-000000000010";
    await expect(explainLoss(open.id, { qty: "60", reason: "spill" }, key)).rejects.toBeInstanceOf(Error);
    await explainLoss(open.id, { qty: "60", reason: "spill" }, key);
    await explainLoss(open.id, { qty: "60", reason: "spill" }, key);
    expect((await getStockLoss({})).items[0]?.explained).toBe("100.000");
    await expect(explainLoss(open.id, { qty: "100", reason: "spill" }, "c0000000-0000-4000-8000-000000000011")).rejects.toMatchObject({
      status: 400,
    } satisfies Partial<ApiError>);
  });

  it("BRIEF-106 P-9: an adjustment moves stock once per clientKey; a refusal is one-shot", async () => {
    stockMockControls.control({ kind: "adjustRefuse", code: "INVENTORY_ITEM_ARCHIVED" });
    const body = { direction: "out" as const, qty: "700", reason: "spill" as const, clientKey: "c0000000-0000-4000-8000-000000000020" };
    await expect(adjustStock(stockIds.jameson, body)).rejects.toMatchObject({ status: 409, code: "INVENTORY_ITEM_ARCHIVED" } satisfies Partial<ApiError>);
    expect((await adjustStock(stockIds.jameson, body)).quantityOnHand).toBe("420.000");
    expect((await adjustStock(stockIds.jameson, body)).quantityOnHand).toBe("420.000");
    expect(mockWrites().filter((entry) => entry.url.endsWith("/adjustments"))).toHaveLength(3);
  });
});

describe("override review, count and history mocks (BRIEF-108 P-10)", () => {
  it("lists the three claims newest first through the contract; check stamps Beam once", async () => {
    const list = await getStockOverrides();
    expect(list.items.map((row) => [row.itemName, row.status, row.checkedAt === null])).toEqual([
      ["Gin", "open", true],
      ["Jameson", "unmet", true],
      ["ปีกไก่", "met", false],
    ]);
    const gin = list.items[0];
    if (!gin) throw new Error("Gin claim missing");
    const checked = await checkStockOverride(gin.id, { note: "ok" });
    expect(checked).toMatchObject({ checkedBy: { displayName: "Beam" }, checkNote: "ok" });
    const again = await checkStockOverride(gin.id, { note: "x" });
    expect(again.checkedAt).toBe(checked.checkedAt);
    expect(again.checkNote).toBe("ok");
  });

  it("a missing claim answers 404 once", async () => {
    stockMockControls.control({ kind: "checkMissing" });
    await expect(checkStockOverride("f0000000-0000-4000-8000-000000000002", {})).rejects.toBeInstanceOf(ApiError);
    await expect(checkStockOverride("f0000000-0000-4000-8000-000000000002", {})).resolves.toMatchObject({ checkNote: null });
  });

  it("count: draft → submit freezes the seed on-hand → confirm applies it", async () => {
    expect(await getCurrentCount()).toBeNull();
    await putCurrentCount({
      lines: [
        { inventoryItemId: stockIds.gin, countedQty: "100" },
        { inventoryItemId: stockIds.jameson, countedQty: "1100" },
        { inventoryItemId: stockIds.syrup, countedQty: "450" },
        { inventoryItemId: stockIds.wings, countedQty: null },
      ],
    });
    const variance = await submitCurrentCount();
    expect(variance.lines.map((line) => [line.name, line.systemQty, line.difference, line.differenceValue])).toEqual([
      ["Gin", "0.000", "100.000", "100.00"],
      ["Jameson", "1120.000", "-20.000", "-30.00"],
      ["Syrup", "450.000", "0.000", "0.00"],
    ]);
    expect(variance.totalDifferenceValue).toBe("70.00");
    const result = await confirmCount(variance.id);
    expect(result).toMatchObject({ applied: 2, totalDifferenceValue: "70.00" });
    expect(await getCurrentCount()).toBeNull();
  });

  it("count modes: a draft of Jameson 900, and a refused submit", async () => {
    stockMockControls.control({ kind: "countMode", mode: "draft" });
    const draft = await getCurrentCount();
    expect(draft).toMatchObject({ status: "draft", countedBy: { displayName: "Beam" } });
    stockMockControls.control({ kind: "submitRefuse" });
    await expect(submitCurrentCount()).rejects.toMatchObject({ status: 400 });
  });

  it("history pages by cursor and filters by type and item", async () => {
    const first = await getStockTransactions({});
    expect(first.items.map((row) => row.txType)).toEqual(["count", "adjustment", "usage"]);
    expect(first.nextCursor).toBe("page-2");
    const second = await getStockTransactions({ cursor: "page-2" });
    expect(second.items.map((row) => row.txType)).toEqual(["purchase", "opening"]);
    expect(second.nextCursor).toBeNull();
    expect((await getStockTransactions({ type: "adjustment" })).items).toHaveLength(1);
    expect((await getStockTransactions({ itemId: stockIds.jameson })).items).toHaveLength(2);
  });

  it("BRIEF-114 P-10: stockMode blocks Singha, createStockOverride frees it and logs the write, failures are one-shot", async () => {
    stockMockControls.control({ kind: "stockMode", mode: "single" });
    const blocked = (await getMenuItems()).items.find((entry) => entry.id === SINGHA);
    expect(blocked).toMatchObject({ availableNow: false, unavailableReason: "out_of_stock" });
    expect(blocked?.variants[0]?.blockedBy?.[0]?.inventoryItemId).toBe(stockIds.jameson);

    stockMockControls.control({ kind: "overrideFail", fail: "badQty" });
    await expect(createStockOverride({ menuItemId: SINGHA, claimedQty: "700" })).rejects.toMatchObject({
      status: 400,
      message: "จำนวนไม่ถูกต้อง",
    } satisfies Partial<ApiError>);

    const created = await createStockOverride({ menuItemId: SINGHA, claimedQty: "700" });
    expect(created.menuItemId).toBe(SINGHA);
    expect(created.overrides).toHaveLength(1);
    expect(created.overrides[0]).toMatchObject({ inventoryItemId: stockIds.jameson, claimedQty: "700.000" });

    const freed = (await getMenuItems()).items.find((entry) => entry.id === SINGHA);
    expect(freed).toMatchObject({ availableNow: true, unavailableReason: null });
    expect(freed?.variants[0]?.blockedBy).toBeUndefined();
  });
});
