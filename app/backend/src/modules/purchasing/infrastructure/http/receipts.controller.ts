import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateImageUploadUrlSchema,
  CreateReceiptSchema,
  ImageUploadUrlSchema,
  ReceiptSchema,
  type ImageUploadUrl,
  type Receipt,
  type ReceiptLine,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ReceiptService } from '../../application/receipt.service.js';
import type { IReceiptLineRecord, IReceiptWithPhotoUrl } from '../../domain/receipt.types.js';

@ApiTags('purchasing')
@Controller('purchasing/receipts')
export class ReceiptsController {
  public constructor(private readonly receiptService: ReceiptService) {}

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
