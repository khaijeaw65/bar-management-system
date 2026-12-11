import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';
import { InventoryUnitSchema } from './stock.js';

const PositivePurchaseQtyInputSchema = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'จำนวนต้องเป็นตัวเลขมากกว่า 0 ทศนิยมไม่เกิน 3 ตำแหน่ง')
  .refine((value) => !/^0+(\.0+)?$/.test(value), 'จำนวนต้องมากกว่า 0');

const ExpectedUnitCostInputSchema = MoneySchema.refine(
  (value) => (value.split('.')[0]?.length ?? 0) <= 10,
  'ราคาต้องไม่เกิน 10 หลัก',
);

const ScaledQuantitySchema = z.string().regex(/^\d+\.\d{3}$/);

export const SupplierSchema = z.object({
  id: UuidSchema,
  name: z.string(),
  contactName: z.string().nullable(),
  phone: z.string().nullable(),
  lineId: z.string().nullable(),
  creditDays: z.number().int(),
  note: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Supplier = z.infer<typeof SupplierSchema>;

const supplierFields = {
  name: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ขาย').max(200, 'ชื่อผู้ขายยาวเกิน 200 ตัวอักษร'),
  contactName: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ติดต่อ').max(200, 'ชื่อผู้ติดต่อยาวเกิน 200 ตัวอักษร').nullable(),
  phone: z.string().trim().min(1, 'กรุณากรอกเบอร์โทร').max(20, 'เบอร์โทรยาวเกิน 20 ตัวอักษร').nullable(),
  lineId: z.string().trim().min(1, 'กรุณากรอก LINE ID').max(100, 'LINE ID ยาวเกิน 100 ตัวอักษร').nullable(),
  creditDays: z
    .number({ message: 'เครดิตวันต้องเป็นจำนวนเต็ม' })
    .int('เครดิตวันต้องเป็นจำนวนเต็ม')
    .min(0, 'เครดิตวันต้องไม่ติดลบ')
    .max(365, 'เครดิตวันต้องไม่เกิน 365 วัน'),
  note: z.string().trim().min(1, 'กรุณากรอกหมายเหตุ').max(1000, 'หมายเหตุยาวเกิน 1000 ตัวอักษร').nullable(),
};

export const CreateSupplierSchema = z.object(supplierFields);
export type CreateSupplier = z.infer<typeof CreateSupplierSchema>;

export const UpdateSupplierSchema = z.object(supplierFields);
export type UpdateSupplier = z.infer<typeof UpdateSupplierSchema>;

export const SupplierListSchema = z.array(SupplierSchema);
export type SupplierList = z.infer<typeof SupplierListSchema>;

export const PurchaseOrderStatusSchema = z.enum([
  'draft',
  'sent',
  'received',
  'closed_short',
  'cancelled',
]);
export type PurchaseOrderStatus = z.infer<typeof PurchaseOrderStatusSchema>;

export const PurchaseOrderLineInputSchema = z.object({
  inventoryItemId: UuidSchema,
  qtyPurchaseUnits: PositivePurchaseQtyInputSchema,
  expectedUnitCost: ExpectedUnitCostInputSchema.nullable(),
});
export type PurchaseOrderLineInput = z.infer<typeof PurchaseOrderLineInputSchema>;

const purchaseOrderFields = {
  supplierId: UuidSchema,
  note: z.string().trim().min(1, 'กรุณากรอกหมายเหตุ').max(1000, 'หมายเหตุยาวเกิน 1000 ตัวอักษร').nullable(),
  lines: z
    .array(PurchaseOrderLineInputSchema)
    .min(1, 'ต้องมีอย่างน้อย 1 รายการ')
    .max(100, 'มีได้ไม่เกิน 100 รายการ')
    .superRefine((lines, ctx) => {
      const seen = new Set<string>();
      lines.forEach((line, index) => {
        if (seen.has(line.inventoryItemId)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'inventoryItemId'],
            message: 'รายการสต็อกซ้ำในใบสั่งซื้อ',
          });
        }
        seen.add(line.inventoryItemId);
      });
    }),
};

export const CreatePurchaseOrderSchema = z.object(purchaseOrderFields);
export type CreatePurchaseOrder = z.infer<typeof CreatePurchaseOrderSchema>;

export const UpdatePurchaseOrderSchema = z.object(purchaseOrderFields);
export type UpdatePurchaseOrder = z.infer<typeof UpdatePurchaseOrderSchema>;

export const PurchaseOrderLineSchema = z.object({
  id: UuidSchema,
  inventoryItemId: UuidSchema,
  itemName: z.string(),
  unit: InventoryUnitSchema,
  containerName: z.string().nullable(),
  purchaseUnit: z.string().nullable(),
  unitsPerPurchase: ScaledQuantitySchema.nullable(),
  qtyPurchaseUnits: ScaledQuantitySchema,
  expectedUnitCost: MoneySchema.nullable(),
  lineTotal: MoneySchema.nullable(),
});
export type PurchaseOrderLine = z.infer<typeof PurchaseOrderLineSchema>;

export const PurchaseOrderSchema = z.object({
  id: UuidSchema,
  poNo: z.string(),
  supplierId: UuidSchema,
  supplierName: z.string(),
  status: PurchaseOrderStatusSchema,
  sentAt: IsoDateTimeSchema.nullable(),
  note: z.string().nullable(),
  lines: z.array(PurchaseOrderLineSchema),
  expectedTotal: MoneySchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PurchaseOrder = z.infer<typeof PurchaseOrderSchema>;

export const PurchaseOrderListQuerySchema = z.object({
  status: PurchaseOrderStatusSchema.optional(),
  cursor: UuidSchema.optional(),
  limit: z.coerce
    .number({ message: 'limit ต้องเป็นตัวเลข' })
    .int('limit ต้องเป็นจำนวนเต็ม')
    .min(1, 'limit ต้องอยู่ระหว่าง 1–100')
    .max(100, 'limit ต้องอยู่ระหว่าง 1–100')
    .default(50),
});
export type PurchaseOrderListQuery = z.infer<typeof PurchaseOrderListQuerySchema>;

export const PurchaseOrderListSchema = z.object({
  items: z.array(PurchaseOrderSchema),
  nextCursor: UuidSchema.nullable(),
  counts: z.object({
    all: z.number().int().min(0),
    draft: z.number().int().min(0),
    sent: z.number().int().min(0),
    received: z.number().int().min(0),
    closed_short: z.number().int().min(0),
    cancelled: z.number().int().min(0),
  }),
});
export type PurchaseOrderList = z.infer<typeof PurchaseOrderListSchema>;

export const SendPurchaseOrderResultSchema = z.object({
  order: PurchaseOrderSchema,
  message: z.string(),
});
export type SendPurchaseOrderResult = z.infer<typeof SendPurchaseOrderResultSchema>;
