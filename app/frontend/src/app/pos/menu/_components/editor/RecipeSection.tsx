"use client";

import type { StockListItem } from "@bar/contracts";
import { useState } from "react";
import type { DraftErrors, MenuDraft } from "../../_lib/draft";
import { linesOf, type RecipeDraft } from "../../_lib/recipe";
import { EditorCard } from "./EditorCard";
import { RecipePicker } from "./RecipePicker";
import { RecipeVariant } from "./RecipeVariant";

/**
 * CD-16 menu-recipe: what each option takes from stock, saved with the menu (P-9). `stockItems` undefined =
 * the person has menu:write but not inventory:manage — read-only counts (ui.md S3).
 */
export function RecipeSection({
  menu,
  recipes,
  errors,
  stockItems,
  onAdd,
  onQuantity,
  onRemove,
}: Readonly<{
  menu: MenuDraft;
  recipes: RecipeDraft;
  errors: DraftErrors;
  stockItems?: StockListItem[];
  onAdd: (variantKey: string, item: StockListItem) => void;
  onQuantity: (variantKey: string, itemId: string, quantity: string) => void;
  onRemove: (variantKey: string, itemId: string) => void;
}>) {
  const [picking, setPicking] = useState<string | null>(null);
  // BRIEF-102 P-2: a list without averageCost means no cost known, never a value.
  const costs = stockItems ? new Map(stockItems.map((item) => [item.id, item.averageCost ?? null])) : undefined;

  return (
    <section aria-label="ตัดสต็อก">
      <EditorCard title="ตัดสต็อก">
        <p className="text-small text-text-muted">ต่อ 1 ที่ขาย · ตัดเมื่อสั่งออเดอร์ · สูตรที่แก้ใช้กับออเดอร์ใหม่เท่านั้น</p>
        {menu.variants.map((variant) => (
          <RecipeVariant
            key={variant.key}
            variant={variant}
            lines={linesOf(recipes, variant.key)}
            errors={errors}
            costs={costs}
            onAdd={() => setPicking(variant.key)}
            onQuantity={(itemId, quantity) => onQuantity(variant.key, itemId, quantity)}
            onRemove={(itemId) => onRemove(variant.key, itemId)}
          />
        ))}
        <p className="text-small text-text-muted">ไม่มีบรรทัด = ไม่ตัดสต็อก · หมวด C แสดงในสูตรแต่ไม่ตัด · หน่วยตามรายการสต็อก (ml / ชิ้น / ที่)</p>
      </EditorCard>
      {picking && stockItems ? (
        <RecipePicker
          items={stockItems}
          taken={new Set(linesOf(recipes, picking).map((line) => line.inventoryItemId))}
          onPick={(item) => {
            onAdd(picking, item);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </section>
  );
}
