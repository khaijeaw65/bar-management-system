import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CreateImageUploadUrlSchema,
  CreateReceiptSchema,
  ImageUploadUrlSchema,
  MarkReceiptPaidSchema,
  ReceiptListQuerySchema,
  ReceiptListSchema,
  ReceiptSchema,
  UuidSchema,
  type ImageUploadUrl,
  type Receipt,
  type ReceiptLine,
  type ReceiptList,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ReceiptAdminService } from '../../application/receipt-admin.service.js';
import { ReceiptService } from '../../application/receipt.service.js';
import type { IReceiptLineRecord, IReceiptWithPhotoUrl } from '../../domain/receipt.types.js';

const NOT_FOUND = 'ไม่พบใบรับสินค้า';

@ApiTags('purchasing')
@Controller('purchasing/receipts')
export class ReceiptsController {
  public constructor(
    private readonly receiptService: ReceiptService,
    private readonly receiptAdminService: ReceiptAdminService,
  ) {}

  @Get()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'List stock receipts with filters, cursor pagination, and counts',
    description:
      `${staffAccess('purchasing:manage')} Ordered newest first (` +
      '`receivedAt DESC, id DESC`). Counts cover all receipts regardless of filters.',
  })
  @ApiQuery({ name: 'paid', required: false, schema: zodToOpenApi(ReceiptListQuerySchema.shape.paid.unwrap()) })
  @ApiQuery({ name: 'from', required: false, schema: zodToOpenApi(ReceiptListQuerySchema.shape.from.unwrap()) })
  @ApiQuery({ name: 'to', required: false, schema: zodToOpenApi(ReceiptListQuerySchema.shape.to.unwrap()) })
  @ApiQuery({ name: 'cursor', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiQuery({ name: 'limit', required: false, schema: zodToOpenApi(ReceiptListQuerySchema.shape.limit) })
  @ApiEnvelopedOk(ReceiptListSchema)
  public async list(@Query() query: unknown): Promise<ReceiptList> {
    const parsed = ReceiptListQuerySchema.parse(query);
    const page = await this.receiptAdminService.list(parsed);
    return {
      items: page.items.map((item) => this.toResponse(item)),
      nextCursor: page.nextCursor,
      counts: page.counts,
    };
  }

  @Post('image-upload-url')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Presigned POST for a receipt photo',
    description:
      `${staffAccess('purchasing:manage')} Valid 5 minutes. POST the form (\`fields\` first, then the file) to \`url\`; ` +
      'S3 enforces Content-Type and the 5 MB limit. Pass the returned `key` as `photoKey` when creating the receipt.',
  })
  @ApiBody({ schema: zodToOpenApi(CreateImageUploadUrlSchema) })
  @ApiEnvelopedOk(ImageUploadUrlSchema)
  public async createImageUploadUrl(@Body() body: unknown): Promise<ImageUploadUrl> {
    const parsed = CreateImageUploadUrlSchema.parse(body);
    return await this.receiptService.createUploadUrl(parsed);
  }

  @Post()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Receive a purchase order or record a cash buy receipt',
    description:
      `${staffAccess('purchasing:manage')} Idempotent by \`clientKey\` in the body (same target replays 201; ` +
      'different source / PO / supplier → 409 IDEMPOTENCY_KEY_REUSED). Closed or cancelled PO → 409 PO_NOT_OPEN.',
  })
  @ApiBody({ schema: zodToOpenApi(CreateReceiptSchema) })
  @ApiEnvelopedCreated(ReceiptSchema)
  public async create(
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<Receipt> {
    const parsed = CreateReceiptSchema.parse(body);
    const saved = await this.receiptService.create({ input: parsed, actorId: user.sub });
    return this.toResponse(saved);
  }

  @Post(':id/mark-paid')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Mark an unpaid receipt as paid',
    description:
      `${staffAccess('purchasing:manage')} Idempotent on already-paid receipts (keeps first paidAt). ` +
      'Cancelled receipt → 409 CONFLICT. Future paidAt → 400 VALIDATION_ERROR.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(MarkReceiptPaidSchema) })
  @ApiEnvelopedOk(ReceiptSchema)
  public async markPaid(@Param('id') id: string, @Body() body: unknown): Promise<Receipt> {
    const parsed = MarkReceiptPaidSchema.parse(body);
    const saved = await this.receiptAdminService.markPaid({
      receiptId: requireUuid(id, NOT_FOUND),
      input: parsed,
    });
    return this.toResponse(saved);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Cancel a receipt and reverse its stock and average cost',
    description:
      `${staffAccess('purchasing:manage')} Idempotent on already-cancelled receipts. ` +
      'Blocked if a later non-cancelled receipt holds any of its items → 409 RECEIPT_CANCEL_BLOCKED.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(ReceiptSchema)
  public async cancel(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<Receipt> {
    const saved = await this.receiptAdminService.cancel({
      receiptId: requireUuid(id, NOT_FOUND),
      actorId: user.sub,
    });
    return this.toResponse(saved);
  }

  private toResponse(saved: IReceiptWithPhotoUrl): Receipt {
    const { receipt, photoUrl } = saved;
    return {
      id: receipt.id,
      source: receipt.source,
      po: receipt.po,
      supplierId: receipt.supplierId,
      supplierName: receipt.supplierName,
      receivedAt: receipt.receivedAt.toISOString(),
      total: receipt.total,
      paymentMethod: receipt.paymentMethod,
      paid: receipt.paid,
      dueDate: receipt.dueDate,
      paidAt: receipt.paidAt ? receipt.paidAt.toISOString() : null,
      cancelledAt: receipt.cancelledAt ? receipt.cancelledAt.toISOString() : null,
      photoUrl,
      lines: receipt.lines.map((line) => this.toLineResponse(line)),
      createdAt: receipt.createdAt.toISOString(),
    };
  }

  private toLineResponse(line: IReceiptLineRecord): ReceiptLine {
    return {
      id: line.id,
      inventoryItemId: line.inventoryItemId,
      description: line.description,
      qtyPurchaseUnits: line.qtyPurchaseUnits,
      qtyBaseUnits: line.qtyBaseUnits,
      lineTotal: line.lineTotal,
      unitCostBase: line.unitCostBase,
      isExpense: line.isExpense,
      overOrdered: line.overOrdered,
    };
  }
}
