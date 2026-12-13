"use client";

import { pinErrorText, serverMessages } from "../../_lib/errors";
import type { useCategoriesScreen } from "../_hooks/useCategoriesScreen";
import { CategoryNameDialog } from "./CategoryNameDialog";
import { DeleteCategoryDialog } from "./DeleteCategoryDialog";

/** Whichever category dialog is open: add / rename (recurring·5) or delete with PIN (·7–9). */
export function CategoryDialogs({ screen }: Readonly<{ screen: ReturnType<typeof useCategoriesScreen> }>) {
  const { dialog, data, close } = screen;
  if (dialog === null) return null;
  if (dialog.kind === "delete") {
    const category = dialog.category;
    return (
      <DeleteCategoryDialog
        category={category}
        pending={data.remove.isPending}
        error={pinErrorText(data.remove.error)}
        onTyping={() => data.remove.reset()}
        onConfirm={(pin, affected) => screen.remove(category, pin, affected)}
        onClose={close}
      />
    );
  }
  const writing = dialog.kind === "rename" ? data.update : data.create;
  return (
    <CategoryNameDialog
      category={dialog.kind === "rename" ? dialog.category : null}
      pending={writing.isPending}
      serverErrors={writing.error ? serverMessages(writing.error) : []}
      onSave={screen.saveName}
      onClose={close}
    />
  );
}
