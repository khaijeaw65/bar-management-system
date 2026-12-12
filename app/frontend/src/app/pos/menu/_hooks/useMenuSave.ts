"use client";

import { MenuItemSchema, type CreateMenuItem, type MenuItem, type UpdateMenuItem } from "@bar/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { createMenuItem, updateMenuItem } from "@/lib/api/menu";
import { generateUuid } from "@/lib/utils/uuid";
import { renamesOf, validate, type DraftErrors, type MenuDraft, type Rename } from "../_lib/draft";

function staleCopy(error: unknown): MenuItem | null {
  if (!(error instanceof ApiError) || error.status !== 409 || error.code !== "MENU_ITEM_STALE") return null;
  const details = (error.data as { details?: unknown } | null)?.details;
  const parsed = MenuItemSchema.safeParse(details);
  return parsed.success ? parsed.data : null;
}

// `extraErrors` block the save too (the ตัดสต็อก lines, BRIEF-099); `onSaved` runs after the menu is stored (P-9).
export function useMenuSave(
  { item, base, draft }: Readonly<{ item: MenuItem | undefined; base: MenuDraft; draft: MenuDraft }>,
  { extraErrors, onSaved }: Readonly<{ extraErrors: DraftErrors; onSaved: (saved: MenuItem) => void }>,
) {
  const client = useQueryClient();
  const [attempted, setAttempted] = useState(false);
  const [renames, setRenames] = useState<Rename[] | null>(null);
  const [stale, setStale] = useState<MenuItem | null>(null);
  // One key per payload: a retry of the same body replays, an edited body starts a new request.
  const keyed = useRef({ body: "", key: generateUuid() });

  const mutation = useMutation({
    mutationFn: (payload: CreateMenuItem | UpdateMenuItem) => {
      if (item) return updateMenuItem(item.id, payload as UpdateMenuItem);
      const body = JSON.stringify(payload);
      if (keyed.current.body !== body) keyed.current = { body, key: generateUuid() };
      return createMenuItem(payload as CreateMenuItem, keyed.current.key);
    },
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: ["menu"] });
      onSaved(saved);
    },
    onError: (error) => setStale(staleCopy(error)),
  });

  const result = validate(draft, item?.updatedAt);
  const blocked = !result.ok || Object.keys(extraErrors).length > 0;
  const send = () => {
    if (result.ok && !blocked && !mutation.isPending) mutation.mutate(result.payload);
  };

  return {
    errors: attempted ? { ...(result.ok ? {} : result.errors), ...extraErrors } : {},
    renames,
    stale,
    pending: mutation.isPending,
    failure: mutation.isError && !stale ? mutation.error.message : null,
    submit: () => {
      setAttempted(true);
      if (blocked) return;
      const changed = item ? renamesOf(base, draft) : [];
      if (changed.length > 0) setRenames(changed);
      else send();
    },
    confirmRename: () => {
      setRenames(null);
      send();
    },
    cancelRename: () => setRenames(null),
    clearStale: () => {
      setStale(null);
      mutation.reset();
    },
  };
}
