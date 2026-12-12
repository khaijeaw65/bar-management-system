import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CreatePurchaseOrderSchema,
  PurchaseOrderListQuerySchema,
  PurchaseOrderListSchema,
  PurchaseOrderSchema,
  PurchaseOrderStatusSchema,
  SendPurchaseOrderResultSchema,
  UpdatePurchaseOrderSchema,
  UuidSchema,
  type PurchaseOrder,
  type PurchaseOrderList,
  type SendPurchaseOrderResult,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { PurchaseOrderService } from '../../application/purchase-order.service.js';
import type { IPurchaseOrderView } from '../../application/purchase-order.types.js';

const NOT_FOUND = 'ไม่พบใบสั่งซื้อ';

@ApiTags('purchasing')
@Controller('purchasing/orders')
export class PurchaseOrdersController {
  public constructor(private readonly poService: PurchaseOrderService) {}

  @Get()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'List purchase orders with cursor pagination and status counts',
    description: `${staffAccess('purchasing:manage')} Ordered newest first, lines in entry order.`,
  })
  @ApiQuery({ name: 'status', required: false, schema: zodToOpenApi(PurchaseOrderStatusSchema) })
  @ApiQuery({ name: 'cursor', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiQuery({ name: 'limit', required: false, schema: zodToOpenApi(PurchaseOrderListQuerySchema.shape.limit) })
  @ApiEnvelopedOk(PurchaseOrderListSchema)
  public async list(@Query() query: unknown): Promise<PurchaseOrderList> {
    const parsed = PurchaseOrderListQuerySchema.parse(query);
    const page = await this.poService.list(parsed);
    return {
      items: page.items.map((item) => this.toResponse(item)),
      nextCursor: page.nextCursor,
      counts: page.counts,
    };
  }

  @Post()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Create a draft purchase order',
    description: `${staffAccess('purchasing:manage')} Assigns sequential PO number and stores lines in request order.`,
  })
  @ApiBody({ schema: zodToOpenApi(CreatePurchaseOrderSchema) })
  @ApiEnvelopedCreated(PurchaseOrderSchema)
  public async create(@Body() body: unknown): Promise<PurchaseOrder> {
    const parsed = CreatePurchaseOrderSchema.parse(body);
    return this.toResponse(await this.poService.create(parsed));
  }

  @Patch(':id')
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Edit an open purchase order (draft or sent, whole form)',
    description: `${staffAccess('purchasing:manage')} Replaces lines in request order while keeping status and sentAt. Closed or cancelled → 409 PO_NOT_OPEN.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(UpdatePurchaseOrderSchema) })
  @ApiEnvelopedOk(PurchaseOrderSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<PurchaseOrder> {
    const parsed = UpdatePurchaseOrderSchema.parse(body);
    return this.toResponse(await this.poService.update(requireUuid(id, NOT_FOUND), parsed));
  }

  @Post(':id/send')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Mark a PO sent and return the Thai message to copy into LINE',
    description: `${staffAccess('purchasing:manage')} Idempotent on already-sent POs. Closed or cancelled → 409 PO_NOT_OPEN.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(SendPurchaseOrderResultSchema)
  public async send(@Param('id') id: string): Promise<SendPurchaseOrderResult> {
    const result = await this.poService.send(requireUuid(id, NOT_FOUND));
    return {
      order: this.toResponse(result.order),
      message: result.message,
    };
  }

  @Post(':id/unsend')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Revert a sent PO back to draft',
    description: `${staffAccess('purchasing:manage')} Repeat-safe on draft POs. Closed or cancelled → 409 PO_NOT_OPEN.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(PurchaseOrderSchema)
  public async unsend(@Param('id') id: string): Promise<PurchaseOrder> {
    return this.toResponse(await this.poService.unsend(requireUuid(id, NOT_FOUND)));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Cancel an open purchase order (draft or sent)',
    description: `${staffAccess('purchasing:manage')} Received, closed_short, or already cancelled → 409 PO_NOT_OPEN.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(PurchaseOrderSchema)
  public async cancel(@Param('id') id: string): Promise<PurchaseOrder> {
    return this.toResponse(await this.poService.cancel(requireUuid(id, NOT_FOUND)));
  }

  private toResponse(order: IPurchaseOrderView): PurchaseOrder {
    return {
      id: order.id,
      poNo: order.poNo,
      supplierId: order.supplierId,
      supplierName: order.supplierName,
      status: order.status,
      sentAt: order.sentAt ? order.sentAt.toISOString() : null,
      note: order.note,
      lines: order.lines.map((line) => ({
        id: line.id,
        inventoryItemId: line.inventoryItemId,
        itemName: line.itemName,
        unit: line.unit,
        containerName: line.containerName,
        containerSize: line.containerSize,
        purchaseUnit: line.purchaseUnit,
        unitsPerPurchase: line.unitsPerPurchase,
        qtyPurchaseUnits: line.qtyPurchaseUnits,
        expectedUnitCost: line.expectedUnitCost,
        lineTotal: line.lineTotal,
      })),
      expectedTotal: order.expectedTotal,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    };
  }
}
