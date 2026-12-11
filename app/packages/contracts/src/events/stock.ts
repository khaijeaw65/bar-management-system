import { z } from 'zod';
import { UuidSchema } from '../schemas/common.js';
import { QuantitySchema } from '../schemas/stock.js';

export const STOCK_LOW = 'stock.low';

export const StockLowStatusSchema = z.enum(['low', 'out']);
export type StockLowStatus = z.infer<typeof StockLowStatusSchema>;

export const StockLowPayloadSchema = z.object({
  inventoryItemId: UuidSchema,
  name: z.string(),
  quantityOnHand: QuantitySchema,
  lowStockThreshold: QuantitySchema.nullable(),
  status: StockLowStatusSchema,
});

export type StockLowPayload = z.infer<typeof StockLowPayloadSchema>;
