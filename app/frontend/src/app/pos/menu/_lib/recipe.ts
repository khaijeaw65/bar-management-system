import type { StockListItem, MenuItem, MenuItemRecipes, ReplaceRecipeRequest } from "@bar/contracts";
import { toScaled } from "@/lib/stock/decimal";
import { trimQuantity } from "@/lib/stock/quantity";
import { variantNameKey, type DraftErrors, type MenuDraft, type VariantDraft } from "./draft";

/** One ตัดสต็อก line as typed; `quantity` is in the item's base unit. */
export interface RecipeLineDraft {
  inventoryItemId: string;
  name: string;
  category: StockListItem["category"];
  unit: StockListItem["unit"];
  quantity: string;
  isActive: boolean;
}

/** Variant row key (VariantDraft.key) → its lines. */
export type RecipeDraft = Readonly<Record<string, readonly RecipeLineDraft[]>>;

export const recipeLineKey = (variantKey: string, itemId: string) => `recipe.${variantKey}.${itemId}`;

export function recipeDraftOf(recipes: MenuItemRecipes | undefined): RecipeDraft {
  const draft: Record<string, RecipeLineDraft[]> = {};
  for (const variant of recipes?.variants ?? []) {
    draft[variant.variantId] = variant.lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      name: line.name,
      category: line.category,
      unit: line.unit,
      quantity: trimQuantity(line.quantity),
      isActive: line.isActive,
    }));
  }
  return draft;
}

export function lineFromItem(item: StockListItem): RecipeLineDraft {
  return {
    inventoryItemId: item.id,
    name: item.name,
    category: item.category,
    unit: item.unit,
    // P-9: a C line has no qty input and is sent as "1" (the API needs > 0; C is never deducted).
    quantity: item.category === "C" ? "1" : "",
    isActive: item.isActive,
  };
}

export function linesOf(recipes: RecipeDraft, variantKey: string): readonly RecipeLineDraft[] {
  return recipes[variantKey] ?? [];
}

function quantityError(line: RecipeLineDraft): string | null {
  if (line.category === "C") return null;
  const value = toScaled(line.quantity, 3);
  if (line.quantity.trim() === "" || (value !== null && value <= BigInt(0))) return "ใส่มากกว่า 0";
  return value === null ? "ใส่ตัวเลข ทศนิยมไม่เกิน 3 ตำแหน่ง" : null;
}

// P-10: a new option is matched to its saved id by trimmed name, so a shared name with a new option that has lines blocks.
function duplicateNameErrors(menu: MenuDraft, recipes: RecipeDraft): DraftErrors {
  const errors: DraftErrors = {};
  const byName = new Map<string, VariantDraft[]>();
  for (const variant of menu.variants) {
    const name = variant.name.trim();
    byName.set(name, [...(byName.get(name) ?? []), variant]);
  }
  for (const group of byName.values()) {
    const ambiguous = group.length > 1 && group.some((variant) => !variant.id && linesOf(recipes, variant.key).length > 0);
    if (ambiguous) for (const variant of group) errors[variantNameKey(variant.key)] = "ชื่อตัวเลือกซ้ำ";
  }
  return errors;
}

/** Errors that block the whole Save: a line qty (P-9) and the P-10 duplicate-name rule. */
export function recipeErrors(menu: MenuDraft, recipes: RecipeDraft): DraftErrors {
  const errors = duplicateNameErrors(menu, recipes);
  for (const variant of menu.variants) {
    for (const line of linesOf(recipes, variant.key)) {
      const error = quantityError(line);
      if (error) errors[recipeLineKey(variant.key, line.inventoryItemId)] = error;
    }
  }
  return errors;
}

const comparable = (lines: readonly RecipeLineDraft[]) =>
  JSON.stringify(lines.map((line) => [line.inventoryItemId, trimQuantity(line.quantity.trim())]).sort());

/** P-9: options whose lines differ from what was loaded (a new option: when it has lines), in the form's order. */
export function changedVariants(menu: MenuDraft, base: RecipeDraft, recipes: RecipeDraft): VariantDraft[] {
  return menu.variants.filter((variant) => {
    const lines = linesOf(recipes, variant.key);
    if (!variant.id) return lines.length > 0;
    return comparable(lines) !== comparable(linesOf(base, variant.key));
  });
}

export function isRecipeDirty(menu: MenuDraft, base: RecipeDraft, recipes: RecipeDraft): boolean {
  return changedVariants(menu, base, recipes).length > 0;
}

export function requestOf(lines: readonly RecipeLineDraft[]): ReplaceRecipeRequest {
  return { lines: lines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: line.quantity.trim() })) };
}

/** An existing option keeps its id; a new one takes the saved active option of the same trimmed name that was not in the form. */
export function savedVariantId(variant: VariantDraft, saved: Pick<MenuItem, "variants">, menu: MenuDraft): string | null {
  if (variant.id) return variant.id;
  const known = new Set(menu.variants.flatMap((candidate) => (candidate.id ? [candidate.id] : [])));
  const match = saved.variants.find(
    (candidate) => candidate.isAvailable && !known.has(candidate.id) && candidate.name.trim() === variant.name.trim(),
  );
  return match ? match.id : null;
}
