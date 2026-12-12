"use client";

import type { FormEvent } from "react";
import type { StockListItem, MenuCategory, MenuItem, MenuItemRecipes, ModifierGroupAdmin } from "@bar/contracts";
import { LeaveDialog } from "@/components/ui/LeaveDialog";
import { createImageUploadUrl } from "@/lib/api/menu";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { useMenuDraft } from "../../_hooks/useMenuDraft";
import { usePhotoUpload } from "../../_hooks/usePhotoUpload";
import { useMenuSave } from "../../_hooks/useMenuSave";
import { useRecipeDraft } from "../../_hooks/useRecipeDraft";
import { useRecipeSave } from "../../_hooks/useRecipeSave";
import { isRecipeDirty, recipeErrors } from "../../_lib/recipe";
import { EditorActions } from "./EditorActions";
import { EditorAlerts } from "./EditorAlerts";
import { EditorColumns } from "./EditorColumns";
import { EditorHeading } from "./EditorHeading";
import { RenameDialog } from "./RenameDialog";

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
  stockItems?: StockListItem[];
}>) {
  const state = useMenuDraft(item);
  const recipes = useRecipeDraft(loadedRecipes);
  const recipeSave = useRecipeSave({ menu: state.draft, base: recipes.base, draft: recipes.draft });
  const save = useMenuSave(state, {
    extraErrors: stockItems ? recipeErrors(state.draft, recipes.draft) : {},
    onSaved: recipeSave.start,
  });
  const upload = usePhotoUpload(createImageUploadUrl, (photo) => state.patch({ photo: { kind: "new", ...photo } }));
  const recipeDirty = isRecipeDirty(state.draft, recipes.base, recipes.draft);
  const guard = useLeaveGuard(state.dirty || recipeDirty || recipeSave.unfinished);
  const title = item ? "แก้ไขเมนู" : "เพิ่มเมนูใหม่";
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.submit();
  };
  const onReload = (latest: MenuItem) => {
    state.reload(latest);
    save.clearStale();
  };

  return (
    <form noValidate aria-label={title} className="flex flex-col gap-4" onSubmit={onSubmit}>
      <EditorHeading title={title} crumb={item ? state.base.name : title} dirty={state.dirty || recipeDirty} />
      <EditorAlerts
        errorCount={Object.keys(save.errors).length}
        stale={save.stale}
        failure={save.failure}
        recipeFailure={recipeSave.failure}
        onReload={onReload}
      />
      <EditorColumns
        state={state}
        recipes={recipes}
        upload={upload}
        errors={save.errors}
        categories={categories}
        groups={groups}
        stockItems={stockItems}
      />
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
