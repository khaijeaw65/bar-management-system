"use client";

import type { InventoryItem, MenuCategory, ModifierGroupAdmin } from "@bar/contracts";
import type { useMenuDraft } from "../../_hooks/useMenuDraft";
import type { usePhotoUpload } from "../../_hooks/usePhotoUpload";
import type { useRecipeDraft } from "../../_hooks/useRecipeDraft";
import type { DraftErrors } from "../../_lib/draft";
import { AddOnsSection } from "./AddOnsSection";
import { BasicsSection } from "./BasicsSection";
import { PhotoField } from "./PhotoField";
import { RecipeSection } from "./RecipeSection";
import { TypeSection } from "./TypeSection";
import { VariantsSection } from "./VariantsSection";

// The editor's two columns: what the item is (left), what it sells and takes from stock (right).
export function EditorColumns({
  state,
  recipes,
  upload,
  errors,
  categories,
  groups,
  stockItems,
}: Readonly<{
  state: ReturnType<typeof useMenuDraft>;
  recipes: ReturnType<typeof useRecipeDraft>;
  upload: ReturnType<typeof usePhotoUpload>;
  errors: DraftErrors;
  categories: MenuCategory[];
  groups: ModifierGroupAdmin[];
  stockItems?: InventoryItem[];
}>) {
  const { draft } = state;
  const photo = (
    <PhotoField
      savedUrl={state.item?.imageUrl ?? null}
      photo={draft.photo}
      upload={upload.state}
      onPick={upload.pick}
      onCancel={upload.cancel}
      onRemove={() => state.patch({ photo: { kind: "remove" } })}
    />
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <BasicsSection draft={draft} errors={errors} categories={categories} onChange={state.patch} photo={photo} />
        <TypeSection draft={draft} errors={errors} onChange={state.patch} />
      </div>
      <div className="flex flex-col gap-4">
        <VariantsSection draft={draft} errors={errors} onChange={state.patchVariant} onAdd={state.addVariant} onRemove={state.removeVariant} />
        {draft.itemType === "charge" ? null : (
          <RecipeSection
            menu={draft}
            recipes={recipes.draft}
            errors={errors}
            stockItems={stockItems}
            onAdd={recipes.add}
            onQuantity={recipes.setQuantity}
            onRemove={recipes.remove}
          />
        )}
        <AddOnsSection groups={groups} selected={draft.modifierGroupIds} onToggle={state.toggleGroup} />
      </div>
    </div>
  );
}
