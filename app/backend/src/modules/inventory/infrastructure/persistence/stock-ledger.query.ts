import { In, type FindManyOptions } from 'typeorm';
import type { InventoryItemEntity } from './inventory-item.entity.js';

// P-9: stock items are write-locked in id order, so two transactions that touch the same items queue, never cross.
export function lockItemsQuery(itemIds: string[]): FindManyOptions<InventoryItemEntity> {
  return {
    where: { id: In(itemIds) },
    order: { id: 'ASC' },
    lock: { mode: 'pessimistic_write' },
  };
}
