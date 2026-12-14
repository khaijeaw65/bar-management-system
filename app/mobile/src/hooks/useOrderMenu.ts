import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { MenuCategory, MenuItem } from '@bar/contracts';
import { getMenuCategories, getMenuItems } from '../lib/api/menu';
import { orderedItems, sortedCategories } from '../lib/order/menu-list';

export interface OrderMenu {
  categories: MenuCategory[];
  items: MenuItem[];
  isPending: boolean;
  isError: boolean;
  refetch: () => void;
}

/** Categories + items for the order screen, sorted once; filtering stays client-side (AC-4). */
export function useOrderMenu(): OrderMenu {
  const categories = useQuery({ queryKey: ['menu', 'categories'], queryFn: getMenuCategories });
  const items = useQuery({ queryKey: ['menu', 'items'], queryFn: getMenuItems });
  const sorted = useMemo(() => {
    if (!categories.data || !items.data) return { categories: [], items: [] };
    return {
      categories: sortedCategories(categories.data.items),
      items: orderedItems(categories.data.items, items.data.items),
    };
  }, [categories.data, items.data]);
  return {
    ...sorted,
    isPending: categories.isPending || items.isPending,
    // A failed background refetch keeps the rows: the error state is only for a menu that never loaded.
    isError: (categories.isError && !categories.data) || (items.isError && !items.data),
    refetch: () => {
      if (categories.isError) void categories.refetch();
      if (items.isError) void items.refetch();
    },
  };
}
