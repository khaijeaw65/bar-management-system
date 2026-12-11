import type {
  BlockedIngredient,
  MenuItem,
  MenuModifierGroup,
  UnavailableReason,
} from '@bar/contracts';
import type { MenuItemRecord, MenuVariantRecord } from '../domain/menu.types.js';

export interface MenuListQuery {
  categoryId?: string;
  availableOnly: boolean;
  /** Hidden categories and their items too (back office, BRIEF-039). */
  includeHidden?: boolean;
}

export interface OrderableVariant {
  variantId: string;
  menuItemId: string;
  price: string;
  itemName: string;
  variantName: string;
  itemType: MenuItem['itemType'];
  kitchenTag: MenuItemRecord['kitchenTag'];
  availableNow: boolean;
  unavailableReason: UnavailableReason | null;
  modifierGroups: MenuModifierGroup[];
}

export interface OrderableLookup {
  found: OrderableVariant[];
  missing: string[];
}

export interface OrderableBuildInput {
  ordered: readonly string[];
  records: readonly MenuItemRecord[];
  now: Date;
  blocked: ReadonlyMap<string, BlockedIngredient[]>;
}

export interface OrderableVariantInput {
  record: MenuItemRecord;
  variant: MenuVariantRecord;
  now: Date;
  blocked: ReadonlyMap<string, BlockedIngredient[]>;
}
