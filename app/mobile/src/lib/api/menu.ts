import { MenuCategoryListSchema, MenuItemListSchema, type MenuCategoryList, type MenuItemList } from '@bar/contracts';
import { apiClient } from './client';
import { fetchMockMenuCategories, fetchMockMenuItems } from '../../mocks/menu';

function mocksEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_MOCKS === '1';
}

/** Active categories only — the backend hides inactive ones unless `includeHidden=true`. */
export async function getMenuCategories(): Promise<MenuCategoryList> {
  if (mocksEnabled()) return fetchMockMenuCategories();
  const data = await apiClient.get('/menu/categories');
  return MenuCategoryListSchema.parse(data);
}

/** Every item with variants, modifier groups and `availableNow` inline. */
export async function getMenuItems(): Promise<MenuItemList> {
  if (mocksEnabled()) return fetchMockMenuItems();
  const data = await apiClient.get('/menu/items');
  return MenuItemListSchema.parse(data);
}
