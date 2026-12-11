"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { costPerDrink } from "@/lib/stock/cost";
import { formatTHB } from "@/lib/utils/format";
import { normalizePrice, type DraftErrors, type VariantDraft } from "../../_lib/draft";
import { recipeLineKey, type RecipeLineDraft } from "../../_lib/recipe";
import { RecipeLine } from "./RecipeLine";

const NONE = "ไม่ตัดสต็อก — ตัวเลือกนี้ไม่นับสต็อก";

function costText(lines: readonly RecipeLineDraft[], costs: ReadonlyMap<string, string | null>, price: string): string | null {
  const drink = costPerDrink(
    lines.map((line) => ({ quantity: line.quantity, averageCost: costs.get(line.inventoryItemId) ?? null })),
    normalizePrice(price),
  );
  if (!drink) return null;
  const percent = drink.percent === null ? "" : ` · ${drink.percent}% ของราคา`;
  return `ต้นทุนวัตถุดิบ ≈ ${formatTHB(drink.cost)}${percent}`;
}

/** One option's lines. `costs` undefined = no inventory:manage: a read-only count, no picker, no cost (ui.md S3). */
export function RecipeVariant({
  variant,
  lines,
  errors,
  costs,
  onAdd,
  onQuantity,
  onRemove,
}: Readonly<{
  variant: VariantDraft;
  lines: readonly RecipeLineDraft[];
  errors: DraftErrors;
  costs?: ReadonlyMap<string, string | null>;
  onAdd: () => void;
  onQuantity: (itemId: string, quantity: string) => void;
  onRemove: (itemId: string) => void;
}>) {
  const name = variant.name.trim() || "ตัวเลือกใหม่";
  const price = normalizePrice(variant.price);
  const cost = costs ? costText(lines, costs, variant.price) : null;

  return (
    <div role="group" aria-label={`ตัดสต็อก ${name}`} className="flex flex-col gap-1 rounded-card bg-surface-raised p-3">
      <span className="text-body-strong text-text-body">
        {name}
        {/^\d+\.\d{2}$/.test(price) ? ` · ${formatTHB(price)}` : null}
      </span>
      {lines.length === 0 ? <span className="text-small text-text-muted">{NONE}</span> : null}
      {!costs && lines.length > 0 ? <span className="text-small text-text-muted">ตัดสต็อก {lines.length} รายการ</span> : null}
      {costs && lines.length > 0 ? (
        <ul>
          {lines.map((line) => (
            <RecipeLine
              key={line.inventoryItemId}
              line={line}
              error={errors[recipeLineKey(variant.key, line.inventoryItemId)]}
              onQuantity={(quantity) => onQuantity(line.inventoryItemId, quantity)}
              onRemove={() => onRemove(line.inventoryItemId)}
            />
          ))}
        </ul>
      ) : null}
      {costs ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onPress={onAdd}>
            <Plus size={16} aria-hidden />
            เพิ่มวัตถุดิบ
          </Button>
          {cost ? <span className="text-small text-text-muted">{cost}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
