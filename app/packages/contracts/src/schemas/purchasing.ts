import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';
import { InvCategorySchema } from './enums.js';
import { InventoryUnitSchema, QuantitySchema } from './stock.js';

const PositivePurchaseQtyInputSchema = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'จำนวนต้องเป็นตัวเลขมากกว่า 0 ทศนิยมไม่เกิน 3 ตำแหน่ง')
  .refine((value) => !/^0+(\.0+)?$/.test(value), 'จำนวนต้องมากกว่า 0');

const ExpectedUnitCostInputSchema = MoneySchema.refine(
  (value) => (value.split('.')[0]?.length ?? 0) <= 10,
  'ราคาต้องไม่เกิน 10 หลัก',
);

const ScaledQuantitySchema = z.string().regex(/^\d+\.\d{3}$/);

const ScaledUnitCostSchema = z.string().regex(/^\d+\.\d{4}$/);

const ReceiptDueDateSchema = z.iso.date({ message: 'วันครบกำหนดต้องเป็นรูปแบบ YYYY-MM-DD' });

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

const purchaseOrderLinesField = z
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
  });

const purchaseOrderFields = {
  supplierId: UuidSchema,
  note: z.string().trim().min(1, 'กรุณากรอกหมายเหตุ').max(1000, 'หมายเหตุยาวเกิน 1000 ตัวอักษร').nullable(),
  lines: purchaseOrderLinesField,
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
  containerSize: ScaledQuantitySchema.nullable(),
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

export const ReceiptSourceSchema = z.enum(['po', 'cash_buy']);
export type ReceiptSource = z.infer<typeof ReceiptSourceSchema>;

export const ReceiptPaymentMethodSchema = z.enum(['transfer', 'cash']);
export type ReceiptPaymentMethod = z.infer<typeof ReceiptPaymentMethodSchema>;

export const ReceiptLineInputSchema = z
  .object({
    inventoryItemId: UuidSchema.nullable(),
    description: z
      .string()
      .trim()
      .min(1, 'กรุณากรอกรายละเอียด')
      .max(200, 'รายละเอียดยาวเกิน 200 ตัวอักษร')
      .nullable(),
    qtyPurchaseUnits: PositivePurchaseQtyInputSchema.nullable(),
    lineTotal: ExpectedUnitCostInputSchema,
  })
  .superRefine((line, ctx) => {
    const hasItem = line.inventoryItemId !== null;
    const hasDescription = line.description !== null;
    if (hasItem === hasDescription) {
      ctx.addIssue({
        code: 'custom',
        path: [hasItem ? 'description' : 'inventoryItemId'],
        message: 'ต้องระบุรายการสต็อกหรือรายละเอียดค่าใช้จ่ายอย่างใดอย่างหนึ่ง',
      });
    }
    if (hasItem && line.qtyPurchaseUnits === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['qtyPurchaseUnits'],
        message: 'กรุณากรอกจำนวนที่รับ',
      });
    }
    if (!hasItem && line.qtyPurchaseUnits !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['qtyPurchaseUnits'],
        message: 'รายการค่าใช้จ่ายไม่ต้องระบุจำนวน',
      });
    }
  });
export type ReceiptLineInput = z.infer<typeof ReceiptLineInputSchema>;

export const CreateReceiptSchema = z
  .object({
    clientKey: UuidSchema,
    source: ReceiptSourceSchema,
    poId: UuidSchema.nullable(),
    supplierId: UuidSchema.nullable(),
    lines: z
      .array(ReceiptLineInputSchema)
      .min(1, 'ต้องมีอย่างน้อย 1 รายการ')
      .max(100, 'มีได้ไม่เกิน 100 รายการ'),
    paymentMethod: ReceiptPaymentMethodSchema,
    paid: z.boolean(),
    dueDate: ReceiptDueDateSchema.nullable(),
    photoKey: z.string().max(500).nullable(),
  })
  .superRefine((input, ctx) => {
    const seen = new Set<string>();
    input.lines.forEach((line, index) => {
      if (line.inventoryItemId === null) return;
      if (seen.has(line.inventoryItemId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', index, 'inventoryItemId'],
          message: 'รายการสต็อกซ้ำในใบรับของ',
        });
      }
      seen.add(line.inventoryItemId);
    });
    if (input.source === 'po' && input.poId === null) {
      ctx.addIssue({ code: 'custom', path: ['poId'], message: 'กรุณาระบุใบสั่งซื้อ' });
    }
    if (input.source === 'po' && input.supplierId !== null) {
      ctx.addIssue({ code: 'custom', path: ['supplierId'], message: 'ใบรับจากใบสั่งซื้อไม่ต้องระบุผู้ขาย' });
    }
    if (input.source === 'cash_buy' && input.poId !== null) {
      ctx.addIssue({ code: 'custom', path: ['poId'], message: 'ซื้อหน้าร้านต้องไม่ระบุใบสั่งซื้อ' });
    }
    if (!input.paid && input.dueDate === null) {
      ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'กรุณาระบุวันครบกำหนดชำระ' });
    }
    if (input.paid && input.dueDate !== null) {
      ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'รายการที่จ่ายแล้วต้องไม่ระบุวันครบกำหนด' });
    }
  });
export type CreateReceipt = z.infer<typeof CreateReceiptSchema>;

export const ReceiptLineSchema = z.object({
  id: UuidSchema,
  inventoryItemId: UuidSchema.nullable(),
  description: z.string(),
  qtyPurchaseUnits: ScaledQuantitySchema.nullable(),
  qtyBaseUnits: ScaledQuantitySchema.nullable(),
  lineTotal: MoneySchema,
  unitCostBase: ScaledUnitCostSchema.nullable(),
  isExpense: z.boolean(),
  overOrdered: z.boolean(),
});
export type ReceiptLine = z.infer<typeof ReceiptLineSchema>;

export const ReceiptSchema = z.object({
  id: UuidSchema,
  source: ReceiptSourceSchema,
  po: z
    .object({
      id: UuidSchema,
      poNo: z.string(),
      status: PurchaseOrderStatusSchema,
    })
    .nullable(),
  supplierId: UuidSchema.nullable(),
  supplierName: z.string().nullable(),
  receivedAt: IsoDateTimeSchema,
  total: MoneySchema,
  paymentMethod: ReceiptPaymentMethodSchema,
  paid: z.boolean(),
  dueDate: z.iso.date().nullable(),
  paidAt: IsoDateTimeSchema.nullable(),
  cancelledAt: IsoDateTimeSchema.nullable(),
  photoUrl: z.url().nullable(),
  lines: z.array(ReceiptLineSchema),
  createdAt: IsoDateTimeSchema,
});
export type Receipt = z.infer<typeof ReceiptSchema>;

export const ReceiptListQuerySchema = z
  .object({
    paid: z.enum(['true', 'false']).optional(),
    from: z.iso.date({ message: 'วันที่เริ่มต้นต้องเป็นรูปแบบ YYYY-MM-DD' }).optional(),
    to: z.iso.date({ message: 'วันที่สิ้นสุดต้องเป็นรูปแบบ YYYY-MM-DD' }).optional(),
    cursor: UuidSchema.optional(),
    limit: z.coerce
      .number({ message: 'limit ต้องเป็นตัวเลข' })
      .int('limit ต้องเป็นจำนวนเต็ม')
      .min(1, 'limit ต้องอยู่ระหว่าง 1–100')
      .max(100, 'limit ต้องอยู่ระหว่าง 1–100')
      .default(50),
  })
  .superRefine((query, ctx) => {
    if (query.from && query.to && query.from > query.to) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด',
      });
    }
  });
export type ReceiptListQuery = z.infer<typeof ReceiptListQuerySchema>;

export const ReceiptListSchema = z.object({
  items: z.array(ReceiptSchema),
  nextCursor: UuidSchema.nullable(),
  counts: z.object({
    all: z.number().int().min(0),
    unpaid: z.number().int().min(0),
    overdue: z.number().int().min(0),
  }),
});
export type ReceiptList = z.infer<typeof ReceiptListSchema>;

export const MarkReceiptPaidSchema = z.object({
  paidAt: IsoDateTimeSchema.optional(),
});
export type MarkReceiptPaid = z.infer<typeof MarkReceiptPaidSchema>;

export const ReorderReasonSchema = z.enum(['threshold', 'request']);
export type ReorderReason = z.infer<typeof ReorderReasonSchema>;

export const ReorderRequestInfoSchema = z.object({
  requestedAt: IsoDateTimeSchema,
  requestedByName: z.string().nullable(),
  note: z.string().nullable(),
});
export type ReorderRequestInfo = z.infer<typeof ReorderRequestInfoSchema>;

export const ReorderItemSchema = z.object({
  inventoryItemId: UuidSchema,
  name: z.string(),
  category: InvCategorySchema,
  unit: InventoryUnitSchema,
  containerName: z.string().nullable(),
  containerSize: ScaledQuantitySchema.nullable(),
  purchaseUnit: z.string().nullable(),
  unitsPerPurchase: ScaledQuantitySchema.nullable(),
  quantityOnHand: QuantitySchema,
  lowStockThreshold: ScaledQuantitySchema.nullable(),
  averageCost: ScaledUnitCostSchema.nullable(),
  defaultSupplierId: UuidSchema.nullable(),
  reason: ReorderReasonSchema,
  request: ReorderRequestInfoSchema.nullable(),
  suggestedQty: ScaledQuantitySchema,
});
export type ReorderItem = z.infer<typeof ReorderItemSchema>;

export const ReorderListSchema = z.object({
  items: z.array(ReorderItemSchema),
});
export type ReorderList = z.infer<typeof ReorderListSchema>;

export const CreateReorderPosSchema = z.object({
  lines: purchaseOrderLinesField,
});
export type CreateReorderPos = z.infer<typeof CreateReorderPosSchema>;

export const ReorderPosResultSchema = z.object({
  orders: z.array(PurchaseOrderSchema),
  unassigned: z.array(UuidSchema),
  alreadyOrdered: z.array(UuidSchema),
});
export type ReorderPosResult = z.infer<typeof ReorderPosResultSchema>;

export const SetDefaultSupplierSchema = z.object({
  supplierId: UuidSchema,
});
export type SetDefaultSupplier = z.infer<typeof SetDefaultSupplierSchema>;

export const DefaultSupplierResultSchema = z.object({
  inventoryItemId: UuidSchema,
  defaultSupplierId: UuidSchema,
});
export type DefaultSupplierResult = z.infer<typeof DefaultSupplierResultSchema>;
