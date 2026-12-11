import { InventoryItemEntity } from './inventory-item.entity.js';
import { InventoryTransactionEntity } from './inventory-transaction.entity.js';
import { MenuVariantIngredientEntity } from './menu-variant-ingredient.entity.js';
import { StockOverrideEntity } from './stock-override.entity.js';

export const inventoryEntities = [
  InventoryItemEntity,
  InventoryTransactionEntity,
  MenuVariantIngredientEntity,
  StockOverrideEntity,
];
