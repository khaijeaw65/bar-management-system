import type { IVarianceLine } from '../../domain/stock-count.types.js';

/** A variance row as read: system_qty is nullable in the table, checked before it becomes an IVarianceLine. */
export interface IRawVarianceLine extends Omit<IVarianceLine, 'systemQty'> {
  systemQty: string | null;
}
