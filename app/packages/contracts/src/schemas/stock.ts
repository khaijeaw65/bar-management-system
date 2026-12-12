import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';
import { InvCategorySchema, InvTxTypeSchema } from './enums.js';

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

// BRIEF-102 P-3: how much of the container that is open now has been sold, in base units.
export const SinceOpenSchema = z.object({ used: QuantitySchema, size: QuantitySchema });
export type SinceOpen = z.infer<typeof SinceOpenSchema>;

// BRIEF-102 P-2 (DR-048 A1): a list item. averageCost only for inventory:manage — absent means "no cost", never a value;
// sinceOpen null = never opened, category C or no container. Writes still answer InventoryItemSchema.
export const StockListItemSchema = InventoryItemSchema.extend({
  averageCost: UnitCostSchema.nullable().optional(),
  sinceOpen: SinceOpenSchema.nullable(),
});
export type StockListItem = z.infer<typeof StockListItemSchema>;

// Active items only, ordered by name, at most 500 rows (no cursor).
export const InventoryItemListSchema = z.array(StockListItemSchema);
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

// BRIEF-099 P-1: every active variant of one menu item with its lines joined to the stock item,
// lines ordered by item name. No cost field — DR-048 A1 (cost only with inventory:manage).
export const MenuItemRecipeLineSchema = z.object({
  inventoryItemId: UuidSchema,
  name: z.string(),
  category: InvCategorySchema,
  unit: InventoryUnitSchema,
  containerName: z.string().nullable(),
  containerSize: QuantitySchema.nullable(),
  quantity: QuantitySchema,
  isActive: z.boolean(),
});
export type MenuItemRecipeLine = z.infer<typeof MenuItemRecipeLineSchema>;

export const MenuItemRecipesSchema = z.object({
  menuItemId: UuidSchema,
  variants: z.array(z.object({ variantId: UuidSchema, lines: z.array(MenuItemRecipeLineSchema) })),
});
export type MenuItemRecipes = z.infer<typeof MenuItemRecipesSchema>;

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

// ---- BRIEF-094: container open, loss, explanations, adjustments, history ----

const PctSchema = z.string().regex(/^\d+\.\d{2}$/);

// P-1: one tap of "เปิดของใหม่"; the client makes a new clientKey per tap, so a double tap is one open (C7).
export const OpenContainerRequestSchema = z.object({ clientKey: UuidSchema });
export type OpenContainerRequest = z.infer<typeof OpenContainerRequestSchema>;

// P-2: the container just finished, measured at this open. null on the item's first open.
export const ContainerOpenPreviousSchema = z.object({
  used: QuantitySchema,
  size: QuantitySchema,
  missing: QuantitySchema,
  pct: PctSchema,
  overThreshold: z.boolean(),
  soldBeyond: z.boolean(),
});
export type ContainerOpenPrevious = z.infer<typeof ContainerOpenPreviousSchema>;

export const ContainerOpenResultSchema = z.object({
  id: UuidSchema,
  openedAt: IsoDateTimeSchema,
  previous: ContainerOpenPreviousSchema.nullable(),
});
export type ContainerOpenResult = z.infer<typeof ContainerOpenResultSchema>;

export const UndoOpenResultSchema = z.object({ id: UuidSchema, undoneAt: IsoDateTimeSchema });
export type UndoOpenResult = z.infer<typeof UndoOpenResultSchema>;

// P-7: CD-17 REASONS — แตก / หก · หมดอายุ / เสีย · ใช้ภายใน / ชิม · อื่น ๆ (ต้องใส่หมายเหตุ).
export const LossReasonSchema = z.enum(['spill', 'expired', 'internal_use', 'other'], {
  message: 'เหตุผลต้องเป็น spill, expired, internal_use หรือ other',
});
export type LossReason = z.infer<typeof LossReasonSchema>;

const NoteInputSchema = z.string().trim().max(500, 'หมายเหตุยาวเกิน 500 ตัวอักษร').optional();

// P-7 / P-8: the adjust and explain drawers share one reason list; "อื่น ๆ" needs a note.
function checkOtherNote(value: { reason: LossReason; note?: string | undefined }, ctx: z.RefinementCtx): void {
  if (value.reason !== 'other') return;
  if (value.note !== undefined && value.note.length > 0) return;
  ctx.addIssue({ code: 'custom', path: ['note'], message: 'เหตุผล "อื่น ๆ" ต้องใส่หมายเหตุ' });
}

// P-13: display name from staff_user; null when the id is unknown.
const StockStaffSchema = z.object({ staffId: UuidSchema, displayName: z.string().nullable() });

export const CreateLossExplanationSchema = z
  .object({ qty: PositiveQuantityInputSchema, reason: LossReasonSchema, note: NoteInputSchema })
  .superRefine(checkOtherNote);
export type CreateLossExplanation = z.infer<typeof CreateLossExplanationSchema>;

export const LossExplanationSchema = z.object({
  id: UuidSchema,
  qty: QuantitySchema,
  reason: LossReasonSchema,
  note: z.string().nullable(),
  createdBy: StockStaffSchema,
  createdAt: IsoDateTimeSchema,
});
export type LossExplanation = z.infer<typeof LossExplanationSchema>;

// P-6: Bangkok business dates, inclusive; defaults and the 92-day cap are applied by the server.
const BusinessDateInputSchema = z.iso.date({ message: 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD' });
export const STOCK_LOSS_MAX_PERIOD_DAYS = 92;

export const StockLossQuerySchema = z.object({
  from: BusinessDateInputSchema.optional(),
  to: BusinessDateInputSchema.optional(),
  flagged: z.enum(['true', 'false'], { message: 'flagged ต้องเป็น true หรือ false' }).optional(),
});
export type StockLossQuery = z.infer<typeof StockLossQuerySchema>;

export const StockLossRowSchema = z.object({
  inventoryItemId: UuidSchema,
  name: z.string(),
  unit: InventoryUnitSchema,
  opens: z.number().int().nonnegative(),
  used: QuantitySchema,
  missing: QuantitySchema,
  explained: QuantitySchema,
  unmetQty: QuantitySchema,
  unaccounted: QuantitySchema,
  unaccountedValue: MoneySchema,
  flagged: z.boolean(),
  // BRIEF-106 P-1: any of the row's measured opens in the range.
  overThreshold: z.boolean(),
  soldBeyond: z.boolean(),
});
export type StockLossRow = z.infer<typeof StockLossRowSchema>;

// Sorted by unaccountedValue desc, then name; at most 500 rows.
export const StockLossListSchema = z.object({ items: z.array(StockLossRowSchema) });
export type StockLossList = z.infer<typeof StockLossListSchema>;

export const StockLossOpenSchema = z.object({
  id: UuidSchema,
  openedAt: IsoDateTimeSchema,
  openedBy: StockStaffSchema,
  size: QuantitySchema,
  used: QuantitySchema,
  missing: QuantitySchema,
  pct: PctSchema,
  overThreshold: z.boolean(),
  soldBeyond: z.boolean(),
  explanations: z.array(LossExplanationSchema),
});
export type StockLossOpen = z.infer<typeof StockLossOpenSchema>;

export const StockLossOverrideSchema = z.object({
  id: UuidSchema,
  menuItemId: UuidSchema,
  claimedQty: QuantitySchema.nullable(),
  status: z.enum(['open', 'met', 'unmet']),
  unmetQty: QuantitySchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type StockLossOverride = z.infer<typeof StockLossOverrideSchema>;

// Opens newest first, at most 200; overrides resolved by those opens.
export const StockLossDetailSchema = z.object({
  item: z.object({
    id: UuidSchema,
    name: z.string(),
    unit: InventoryUnitSchema,
    containerName: z.string().nullable(),
    containerSize: QuantitySchema.nullable(),
  }),
  opens: z.array(StockLossOpenSchema),
  overrides: z.array(StockLossOverrideSchema),
});
export type StockLossDetail = z.infer<typeof StockLossDetailSchema>;

// P-8: a manual stock correction; clientKey makes a repeat of one form one row.
export const CreateStockAdjustmentSchema = z
  .object({
    direction: z.enum(['in', 'out'], { message: 'direction ต้องเป็น in หรือ out' }),
    qty: PositiveQuantityInputSchema,
    reason: LossReasonSchema,
    note: NoteInputSchema,
    clientKey: UuidSchema,
  })
  .superRefine(checkOtherNote);
export type CreateStockAdjustment = z.infer<typeof CreateStockAdjustmentSchema>;

export const StockAdjustmentResultSchema = z.object({ transactionId: UuidSchema, quantityOnHand: QuantitySchema });
export type StockAdjustmentResult = z.infer<typeof StockAdjustmentResultSchema>;

// P-9: newest first (created_at desc, id desc), 50 per page; cursor = the opaque nextCursor of the page before.
export const InventoryTransactionQuerySchema = z.object({
  itemId: UuidSchema.optional(),
  type: InvTxTypeSchema.optional(),
  cursor: z.string().max(100).optional(),
});
export type InventoryTransactionQuery = z.infer<typeof InventoryTransactionQuerySchema>;

export const InventoryTransactionSchema = z.object({
  id: UuidSchema,
  inventoryItemId: UuidSchema,
  itemName: z.string(),
  txType: InvTxTypeSchema,
  deltaQuantity: QuantitySchema,
  reason: z.string().nullable(),
  note: z.string().nullable(),
  unitCostSnapshot: UnitCostSchema.nullable(),
  referenceType: z.string().nullable(),
  referenceId: UuidSchema.nullable(),
  createdBy: StockStaffSchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type InventoryTransaction = z.infer<typeof InventoryTransactionSchema>;

export const InventoryTransactionListSchema = z.object({
  items: z.array(InventoryTransactionSchema),
  nextCursor: z.string().nullable(),
});
export type InventoryTransactionList = z.infer<typeof InventoryTransactionListSchema>;

// ---- BRIEF-096: stock count (blind draft → variance at submit → confirm) ----

// P-4: a count difference may be negative; MoneySchema refuses the sign. Zero is "0.00", never "-0.00".
export const SignedMoneySchema = z.string().regex(/^-?\d+\.\d{2}$/);
export const STOCK_COUNT_MAX_LINES = 500;

// P-1: base units, ≥ 0; null = a line left blank (kept on the draft, skipped at submit).
export const StockCountLineInputSchema = z.object({
  inventoryItemId: UuidSchema,
  countedQty: QuantityInputSchema.nullable(),
});
export type StockCountLineInput = z.infer<typeof StockCountLineInputSchema>;

// P-1: replaces the draft's whole line set. At most 500 lines (NEST-44), each item once.
export const PutStockCountSchema = z.object({
  lines: z
    .array(StockCountLineInputSchema)
    .max(STOCK_COUNT_MAX_LINES, `นับได้ไม่เกิน ${STOCK_COUNT_MAX_LINES} รายการ`)
    .superRefine((lines, ctx) => {
      const seen = new Set<string>();
      lines.forEach((line, index) => {
        if (seen.has(line.inventoryItemId)) {
          ctx.addIssue({ code: 'custom', path: [index, 'inventoryItemId'], message: 'รายการสต็อกซ้ำในการนับ' });
        }
        seen.add(line.inventoryItemId);
      });
    }),
});
export type PutStockCount = z.infer<typeof PutStockCountSchema>;

// P-1: blind — never a system quantity. Lines ordered by name.
export const StockCountDraftSchema = z.object({
  id: UuidSchema,
  status: z.literal('draft'),
  countedBy: StockStaffSchema,
  lines: z.array(
    z.object({
      inventoryItemId: UuidSchema,
      name: z.string(),
      unit: InventoryUnitSchema,
      countedQty: QuantitySchema.nullable(),
    }),
  ),
});
export type StockCountDraft = z.infer<typeof StockCountDraftSchema>;

// P-4: counted lines only, ordered by name; systemQty frozen at submit, money at the live average cost.
export const StockCountVarianceSchema = z.object({
  id: UuidSchema,
  status: z.literal('submitted'),
  submittedAt: IsoDateTimeSchema,
  lines: z.array(
    z.object({
      inventoryItemId: UuidSchema,
      name: z.string(),
      unit: InventoryUnitSchema,
      countedQty: QuantitySchema,
      systemQty: QuantitySchema,
      difference: QuantitySchema,
      differenceValue: SignedMoneySchema,
    }),
  ),
  totalDifferenceValue: SignedMoneySchema,
});
export type StockCountVariance = z.infer<typeof StockCountVarianceSchema>;

// P-2: the current count — a draft, a submitted variance, or none.
export const StockCountCurrentSchema = z.union([StockCountDraftSchema, StockCountVarianceSchema, z.null()]);
export type StockCountCurrent = z.infer<typeof StockCountCurrentSchema>;

// P-5: applied = its count rows; total from those rows' cost snapshots, so a replay answers the same.
export const StockCountResultSchema = z.object({
  id: UuidSchema,
  status: z.literal('confirmed'),
  confirmedAt: IsoDateTimeSchema,
  applied: z.number().int().nonnegative(),
  totalDifferenceValue: SignedMoneySchema,
});
export type StockCountResult = z.infer<typeof StockCountResultSchema>;

// ---- BRIEF-108: "ยังมีของ" review (P-1, P-2) ----

export const StockOverrideStatusSchema = z.enum(['open', 'met', 'unmet'], {
  message: 'status ต้องเป็น open, met หรือ unmet',
});
export type StockOverrideStatus = z.infer<typeof StockOverrideStatusSchema>;

export const StockOverrideQuerySchema = z.object({ status: StockOverrideStatusSchema.optional() });
export type StockOverrideQuery = z.infer<typeof StockOverrideQuerySchema>;

// P-1: unmetValue = ROUND(unmetQty × average cost, 2), a missing cost counts 0; null while unmetQty is null.
// resolvedAt = the resolving open's openedAt or the count's confirmedAt; null while open.
export const StockOverrideRowSchema = z.object({
  id: UuidSchema,
  inventoryItemId: UuidSchema,
  itemName: z.string(),
  unit: InventoryUnitSchema,
  containerName: z.string().nullable(),
  containerSize: QuantitySchema.nullable(),
  menuItemId: UuidSchema,
  staff: StockStaffSchema,
  createdAt: IsoDateTimeSchema,
  systemQty: QuantitySchema,
  claimedQty: QuantitySchema.nullable(),
  status: StockOverrideStatusSchema,
  unmetQty: QuantitySchema.nullable(),
  unmetValue: MoneySchema.nullable(),
  resolvedByType: z.enum(['container_open', 'count']).nullable(),
  resolvedAt: IsoDateTimeSchema.nullable(),
  clearedAt: IsoDateTimeSchema.nullable(),
  checkedBy: StockStaffSchema.nullable(),
  checkedAt: IsoDateTimeSchema.nullable(),
  checkNote: z.string().nullable(),
});
export type StockOverrideRow = z.infer<typeof StockOverrideRowSchema>;

// Newest first (created_at desc, id desc), at most 200 rows, no cursor (§11 Q5).
export const StockOverrideRowListSchema = z.object({ items: z.array(StockOverrideRowSchema) });
export type StockOverrideRowList = z.infer<typeof StockOverrideRowListSchema>;

// P-2: the note is trimmed, ≤ 500; blank or absent is stored as null.
export const CheckStockOverrideSchema = z.object({ note: NoteInputSchema });
export type CheckStockOverride = z.infer<typeof CheckStockOverrideSchema>;
