"use client";

import type { InventoryItem, MenuCategory, MenuItem, MenuItemRecipes, ModifierGroupAdmin } from "@bar/contracts";
import { Breadcrumbs, Chip } from "@heroui/react";
import Link from "next/link";
import { LeaveDialog } from "@/components/ui/LeaveDialog";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { useMenuDraft } from "../../_hooks/useMenuDraft";
import { usePhotoUpload } from "../../_hooks/usePhotoUpload";
import { useMenuSave } from "../../_hooks/useMenuSave";
import { useRecipeDraft } from "../../_hooks/useRecipeDraft";
import { useRecipeSave } from "../../_hooks/useRecipeSave";
import { isRecipeDirty, recipeErrors } from "../../_lib/recipe";
import { AddOnsSection } from "./AddOnsSection";
import { BasicsSection } from "./BasicsSection";
import { EditorActions } from "./EditorActions";
import { EditorAlerts } from "./EditorAlerts";
import { PhotoField } from "./PhotoField";
import { RecipeSection } from "./RecipeSection";
import { RenameDialog } from "./RenameDialog";
import { TypeSection } from "./TypeSection";
import { VariantsSection } from "./VariantsSection";

// `stockItems` only with inventory:manage (ui.md S3): without it the ตัดสต็อก section is read-only.
export function MenuEditor({
  item,
  categories,
  groups,
  recipes: loadedRecipes,
  stockItems,
}: Readonly<{
  item?: MenuItem;
  categories: MenuCategory[];
  groups: ModifierGroupAdmin[];
  recipes?: MenuItemRecipes;
  stockItems?: InventoryItem[];
}>) {
  const state = useMenuDraft(item);
  const recipes = useRecipeDraft(loadedRecipes);
  const recipeSave = useRecipeSave({ menu: state.draft, base: recipes.base, draft: recipes.draft });
  const save = useMenuSave(state, {
    extraErrors: stockItems ? recipeErrors(state.draft, recipes.draft) : {},
    onSaved: recipeSave.start,
  });
  const upload = usePhotoUpload((photo) => state.patch({ photo: { kind: "new", ...photo } }));
  const recipeDirty = isRecipeDirty(state.draft, recipes.base, recipes.draft);
  const guard = useLeaveGuard(state.dirty || recipeDirty || recipeSave.unfinished);
  const { draft } = state;

  return (
    <form
      noValidate
      aria-label={item ? "แก้ไขเมนู" : "เพิ่มเมนูใหม่"}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.submit();
      }}
    >
      <Breadcrumbs>
        <Breadcrumbs.Item>
          <Link href="/pos/menu">เมนู</Link>
        </Breadcrumbs.Item>
        <Breadcrumbs.Item>{item ? state.base.name : "เพิ่มเมนูใหม่"}</Breadcrumbs.Item>
      </Breadcrumbs>
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">{item ? "แก้ไขเมนู" : "เพิ่มเมนูใหม่"}</h1>
        {state.dirty || recipeDirty ? <Chip size="sm">ยังไม่บันทึก</Chip> : null}
      </div>
      <EditorAlerts
        errorCount={Object.keys(save.errors).length}
        stale={save.stale}
        failure={save.failure}
        recipeFailure={recipeSave.failure}
        onReload={(latest) => {
          state.reload(latest);
          save.clearStale();
        }}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <BasicsSection draft={draft} errors={save.errors} categories={categories}
            onChange={state.patch}
            photo={
              <PhotoField
                savedUrl={state.item?.imageUrl ?? null}
                photo={draft.photo}
                upload={upload.state}
                onPick={upload.pick}
                onCancel={upload.cancel}
                onRemove={() => state.patch({ photo: { kind: "remove" } })}
              />
            }
          />
          <TypeSection draft={draft} errors={save.errors} onChange={state.patch} />
        </div>
        <div className="flex flex-col gap-4">
          <VariantsSection
            draft={draft}
            errors={save.errors}
            onChange={state.patchVariant}
            onAdd={state.addVariant}
            onRemove={state.removeVariant}
          />
          {draft.itemType === "charge" ? null : (
            <RecipeSection
              menu={draft}
              recipes={recipes.draft}
              errors={save.errors}
              stockItems={stockItems}
              onAdd={recipes.add}
              onQuantity={recipes.setQuantity}
              onRemove={recipes.remove}
            />
          )}
          <AddOnsSection groups={groups} selected={draft.modifierGroupIds} onToggle={state.toggleGroup} />
        </div>
      </div>
      <EditorActions
        pending={save.pending || recipeSave.running}
        unfinished={recipeSave.unfinished}
        disabled={upload.state.status === "uploading"}
        onCancel={() => guard.go("/pos/menu")}
        onRetry={recipeSave.retry}
      />
      {save.renames ? (
        <RenameDialog renames={save.renames} onConfirm={save.confirmRename} onCancel={save.cancelRename} />
      ) : null}
      {guard.target ? <LeaveDialog onStay={guard.stay} onLeave={guard.leave} /> : null}
    </form>
  );
}
