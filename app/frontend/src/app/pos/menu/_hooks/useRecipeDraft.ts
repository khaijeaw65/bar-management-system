"use client";

import type { InventoryItem, MenuItemRecipes } from "@bar/contracts";
import { useState } from "react";
import { lineFromItem, recipeDraftOf, type RecipeDraft, type RecipeLineDraft } from "../_lib/recipe";

/** The ตัดสต็อก lines per option, beside the menu draft (FE-32: useMenuDraft already holds 3 states). */
export function useRecipeDraft(recipes: MenuItemRecipes | undefined) {
  const [base] = useState(() => recipeDraftOf(recipes));
  const [draft, setDraft] = useState<RecipeDraft>(base);

  const update = (variantKey: string, next: (lines: readonly RecipeLineDraft[]) => RecipeLineDraft[]) =>
    setDraft((current) => ({ ...current, [variantKey]: next(current[variantKey] ?? []) }));

  return {
    base,
    draft,
    add: (variantKey: string, item: InventoryItem) => update(variantKey, (lines) => [...lines, lineFromItem(item)]),
    setQuantity: (variantKey: string, itemId: string, quantity: string) =>
      update(variantKey, (lines) => lines.map((line) => (line.inventoryItemId === itemId ? { ...line, quantity } : line))),
    remove: (variantKey: string, itemId: string) =>
      update(variantKey, (lines) => lines.filter((line) => line.inventoryItemId !== itemId)),
  };
}
