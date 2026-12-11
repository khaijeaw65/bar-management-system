import { z } from 'zod';
import { IsoDateTimeSchema, UuidSchema } from './common.js';
import { InvCategorySchema } from './enums.js';

// Quantities and costs travel as decimal strings, like money (DR-004): NUMERIC(12,3) base units,
// NUMERIC(12,4) cost per base unit. Requests may drop trailing digits; responses carry the DB scale.
const QuantityInputSchema = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'จำนวนต้องเป็นตัวเลขไม่ติดลบ ทศนิยมไม่เกิน 3 ตำแหน่ง');
const PositiveQuantityInputSchema = QuantityInputSchema.refine((value) => Number(value) > 0, 'ต้องมากกว่า 0');
const UnitCostInputSchema = z
  .string()
  .regex(/^\d{1,8}(\.\d{1,4})?$/, 'ต้นทุนต้องเป็นตัวเลขไม่ติดลบ ทศนิยมไม่เกิน 4 ตำแหน่ง');
export const QuantitySchema = z.string().regex(/^-?\d+\.\d{3}$/);
const UnitCostSchema = z.string().regex(/^\d+\.\d{4}$/);

const labelField = (label: string) =>
  z.string().trim().min(1, `กรุณากรอก${label}`).max(50, `${label}ยาวเกิน 50 ตัวอักษร`);

export const InventoryUnitSchema = z.enum(['ml', 'piece', 'portion']);
export type InventoryUnit = z.infer<typeof InventoryUnitSchema>;

// Category C has no status (untracked). out = qty ≤ 0 · low = qty ≤ threshold · else ok.
export const StockStatusSchema = z.enum(['ok', 'low', 'out']);
export type StockStatus = z.infer<typeof StockStatusSchema>;

const itemFields = {
  name: z.string().trim().min(1, 'กรุณากรอกชื่อรายการ').max(200, 'ชื่อรายการยาวเกิน 200 ตัวอักษร'),
  category: InvCategorySchema,
  unit: InventoryUnitSchema,
  containerName: labelField('ชื่อภาชนะ').nullable(),
  containerSize: PositiveQuantityInputSchema.nullable(),
  lowStockThreshold: QuantityInputSchema.nullable(),
  auto86Enabled: z.boolean(),
  purchaseUnit: labelField('หน่วยซื้อ').nullable(),
  unitsPerPurchase: PositiveQuantityInputSchema.nullable(),
};

interface ItemShape {
  category: z.infer<typeof InvCategorySchema>;
  containerName: string | null;
  containerSize: string | null;
  lowStockThreshold: string | null;
  auto86Enabled: boolean;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
}

// P-5 rules 3, 4 and 8: pairs come together; category C is untracked, so no warning level or auto-86.
function checkItemShape(value: ItemShape, ctx: z.RefinementCtx): void {
  if ((value.containerName === null) !== (value.containerSize === null)) {
    ctx.addIssue({ code: 'custom', path: ['containerSize'], message: 'ต้องกรอกชื่อภาชนะพร้อมขนาด' });
  }
  if ((value.purchaseUnit === null) !== (value.unitsPerPurchase === null)) {
    ctx.addIssue({ code: 'custom', path: ['unitsPerPurchase'], message: 'ต้องกรอกหน่วยซื้อพร้อมจำนวนต่อหน่วย' });
  }
  if (value.category === 'C' && value.lowStockThreshold !== null) {
    ctx.addIssue({ code: 'custom', path: ['lowStockThreshold'], message: 'รายการไม่นับ (C) ไม่มีระดับเตือน' });
  }
  if (value.category === 'C' && value.auto86Enabled) {
    ctx.addIssue({ code: 'custom', path: ['auto86Enabled'], message: 'รายการไม่นับ (C) ปิดขายอัตโนมัติไม่ได้' });
  }
}

interface OpeningShape {
  category: z.infer<typeof InvCategorySchema>;
  openingQty?: string | undefined;
  openingUnitCost?: string | null | undefined;
}

// P-1 + P-5 rules 6, 7, 8: an opening row exists only when opening qty > 0, and then needs its cost.
function checkOpening(value: OpeningShape, ctx: z.RefinementCtx): void {
  const hasOpening = value.openingQty !== undefined && Number(value.openingQty) > 0;
  const hasCost = value.openingUnitCost !== undefined && value.openingUnitCost !== null;
  if (hasOpening && !hasCost) {
    ctx.addIssue({ code: 'custom', path: ['openingUnitCost'], message: 'กรุณากรอกต้นทุนต่อหน่วยของยอดยกมา' });
  }
  if (!hasOpening && hasCost) {
    ctx.addIssue({ code: 'custom', path: ['openingUnitCost'], message: 'ไม่มียอดยกมา จึงไม่ต้องกรอกต้นทุน' });
  }
  if (value.category === 'C' && hasOpening) {
    ctx.addIssue({ code: 'custom', path: ['openingQty'], message: 'รายการไม่นับ (C) ไม่มียอดยกมา' });
  }
}

export const CreateInventoryItemSchema = z
  .object({
    ...itemFields,
    openingQty: QuantityInputSchema.optional(),
    openingUnitCost: UnitCostInputSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    checkItemShape(value, ctx);
    checkOpening(value, ctx);
  });
export type CreateInventoryItem = z.infer<typeof CreateInventoryItemSchema>;

// Whole form; stock and cost change only through transactions, never here.
export const UpdateInventoryItemSchema = z.object(itemFields).superRefine(checkItemShape);
export type UpdateInventoryItem = z.infer<typeof UpdateInventoryItemSchema>;

export const InventoryItemSchema = z.object({
  id: UuidSchema,
  name: z.string(),
  category: InvCategorySchema,
  unit: InventoryUnitSchema,
  containerName: z.string().nullable(),
  containerSize: QuantitySchema.nullable(),
  quantityOnHand: QuantitySchema,
  lowStockThreshold: QuantitySchema.nullable(),
  auto86Enabled: z.boolean(),
  purchaseUnit: z.string().nullable(),
  unitsPerPurchase: QuantitySchema.nullable(),
  averageCost: UnitCostSchema.nullable(),
  isActive: z.boolean(),
  status: StockStatusSchema.nullable(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type InventoryItem = z.infer<typeof InventoryItemSchema>;

// status=low means low or out. q: trimmed, case-insensitive substring on the name.
export const InventoryItemListQuerySchema = z.object({
  category: InvCategorySchema.optional(),
  status: z.literal('low').optional(),
  q: z.string().trim().max(200).optional(),
});
export type InventoryItemListQuery = z.infer<typeof InventoryItemListQuerySchema>;

// Active items only, ordered by name, at most 500 rows (no cursor).
export const InventoryItemListSchema = z.array(InventoryItemSchema);
export type InventoryItemList = z.infer<typeof InventoryItemListSchema>;

// BRIEF-087 P-2: a variant's recipe, replaced whole. At most 50 lines (NEST-44), each item once.
export const RecipeLineInputSchema = z.object({
  inventoryItemId: UuidSchema,
  quantity: PositiveQuantityInputSchema,
});
export type RecipeLineInput = z.infer<typeof RecipeLineInputSchema>;

export const ReplaceRecipeRequestSchema = z.object({
  lines: z
    .array(RecipeLineInputSchema)
    .max(50, 'สูตรมีได้ไม่เกิน 50 รายการ')
    .superRefine((lines, ctx) => {
      const seen = new Set<string>();
      lines.forEach((line, index) => {
        if (seen.has(line.inventoryItemId)) {
          ctx.addIssue({ code: 'custom', path: [index, 'inventoryItemId'], message: 'รายการสต็อกซ้ำในสูตร' });
        }
        seen.add(line.inventoryItemId);
      });
    }),
});
export type ReplaceRecipeRequest = z.infer<typeof ReplaceRecipeRequestSchema>;

// P-3: quantities at DB scale, lines ordered by inventoryItemId.
export const RecipeSchema = z.object({
  variantId: UuidSchema,
  lines: z.array(z.object({ inventoryItemId: UuidSchema, quantity: QuantitySchema })),
});
export type Recipe = z.infer<typeof RecipeSchema>;

// BRIEF-090 P-11: staff override ("ยังมีของ") for an auto-86'd menu item; claimedQty in base units (> 0).
export const CreateStockOverrideRequestSchema = z.object({
  menuItemId: UuidSchema,
  claimedQty: PositiveQuantityInputSchema.optional(),
});
export type CreateStockOverrideRequest = z.infer<typeof CreateStockOverrideRequestSchema>;

export const StockOverrideSchema = z.object({
  id: UuidSchema,
  inventoryItemId: UuidSchema,
  systemQty: QuantitySchema,
  claimedQty: QuantitySchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type StockOverride = z.infer<typeof StockOverrideSchema>;

export const StockOverrideListSchema = z.object({
  menuItemId: UuidSchema,
  overrides: z.array(StockOverrideSchema),
});
export type StockOverrideList = z.infer<typeof StockOverrideListSchema>;
