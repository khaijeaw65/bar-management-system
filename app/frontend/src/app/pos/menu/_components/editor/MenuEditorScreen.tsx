"use client";

import { Skeleton } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { LoadError } from "@/components/ui/LoadError";
import { getInventoryItems } from "@/lib/api/inventory";
import { getAdminMenuCategories, getMenuItem, getMenuItemRecipes, getModifierGroups } from "@/lib/api/menu";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { MenuEditor } from "./MenuEditor";

// `id` undefined = the new-item editor. The item is fetched fresh on every open (gcTime 0): its updatedAt is the stale guard.
export function MenuEditorScreen({ id }: Readonly<{ id?: string }>) {
  const item = useQuery({
    queryKey: ["menu", "item", id],
    queryFn: () => getMenuItem(id ?? ""),
    enabled: id !== undefined,
    gcTime: 0,
    retry: false,
  });
  const categories = useQuery({
    queryKey: ["menu", "categories", "admin"],
    queryFn: getAdminMenuCategories,
    retry: false,
  });
  const groups = useQuery({ queryKey: ["menu", "modifier-groups"], queryFn: getModifierGroups, retry: false });
  // BRIEF-099: the saved recipes (menu:write), and the stock list only with inventory:manage (ui.md S3).
  const recipes = useQuery({
    queryKey: ["menu", "recipes", id],
    queryFn: () => getMenuItemRecipes(id ?? ""),
    enabled: id !== undefined,
    gcTime: 0,
    retry: false,
  });
  const canManageStock = usePermissions().can("inventory:manage");
  const stock = useQuery({ queryKey: ["inventory", "items"], queryFn: getInventoryItems, enabled: canManageStock, retry: false });
  const queries = [item, categories, groups, recipes, stock];

  if (queries.some((query) => query.isError)) {
    return <LoadError onRetry={() => queries.forEach((query) => void query.refetch())} />;
  }
  const loading = id !== undefined && (!item.data || !recipes.data);
  if (loading || !categories.data || !groups.data || (canManageStock && !stock.data)) {
    return <Skeleton aria-busy="true" aria-label="กำลังโหลดเมนู" className="h-64 w-full rounded-card" />;
  }

  return (
    <MenuEditor
      item={item.data}
      categories={categories.data.items}
      groups={groups.data.items}
      recipes={recipes.data}
      stockItems={canManageStock ? stock.data : undefined}
    />
  );
}
