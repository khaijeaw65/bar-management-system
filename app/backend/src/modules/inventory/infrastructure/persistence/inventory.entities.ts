import { ContainerOpenEntity } from './container-open.entity.js';
import { InventoryItemEntity } from './inventory-item.entity.js';
import { InventoryTransactionEntity } from './inventory-transaction.entity.js';
import { LossExplanationEntity } from './loss-explanation.entity.js';
import { MenuVariantIngredientEntity } from './menu-variant-ingredient.entity.js';
import { RestockRequestEntity } from './restock-request.entity.js';
import { StockCountLineEntity } from './stock-count-line.entity.js';
import { StockCountEntity } from './stock-count.entity.js';
import { StockOverrideEntity } from './stock-override.entity.js';

export const inventoryEntities = [
  InventoryItemEntity,
  InventoryTransactionEntity,
  MenuVariantIngredientEntity,
  RestockRequestEntity,
  StockOverrideEntity,
  ContainerOpenEntity,
  LossExplanationEntity,
  StockCountEntity,
  StockCountLineEntity,
];
