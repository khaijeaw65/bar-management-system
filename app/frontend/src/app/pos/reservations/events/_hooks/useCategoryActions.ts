"use client";

import type { EventCategory, UpdateEventCategory } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isPermissionDenied } from "@/lib/api/errors";
import { createEventCategory, updateEventCategory } from "@/lib/api/events";
import { failureOf } from "../_lib/failure";
import { orderChanges } from "../_lib/reorder";

const toastRefusal = (error: unknown) => {
  if (!isPermissionDenied(error)) toast.danger(failureOf(error).title);
};

// P-7: every action saves at once; the list and the categories are read again after each.
export function useCategoryActions() {
  const client = useQueryClient();
  const settle = () => client.invalidateQueries({ queryKey: ["events"] });

  const create = useMutation({ mutationFn: createEventCategory, onSettled: settle });
  const rename = useMutation({
    mutationFn: (input: { id: string; name: string }) => updateEventCategory(input.id, { name: input.name }),
    onSettled: settle,
  });
  const activate = useMutation({
    mutationFn: (input: { id: string; body: UpdateEventCategory }) => updateEventCategory(input.id, input.body),
    onError: toastRefusal,
    onSettled: settle,
  });
  const reorder = useMutation({
    mutationFn: async (input: { categories: EventCategory[]; ids: string[] }) => {
      for (const change of orderChanges(input.categories, input.ids)) {
        await updateEventCategory(change.id, { sortOrder: change.sortOrder });
      }
    },
    onError: toastRefusal,
    onSettled: settle,
  });

  return {
    create: (name: string) => create.mutateAsync(name),
    rename: (id: string, name: string) => rename.mutateAsync({ id, name }),
    setActive: (id: string, isActive: boolean) => activate.mutate({ id, body: { isActive } }),
    reorder: (categories: EventCategory[], ids: string[]) => reorder.mutate({ categories, ids }),
    busy: reorder.isPending,
  };
}

export type CategoryActions = ReturnType<typeof useCategoryActions>;
