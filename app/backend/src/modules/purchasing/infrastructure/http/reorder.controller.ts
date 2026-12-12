import { Body, Controller, Get, Headers, Param, Post, Put } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CreateReorderPosSchema,
  DefaultSupplierResultSchema,
  ReorderListSchema,
  ReorderPosResultSchema,
  SetDefaultSupplierSchema,
  UuidSchema,
  type CreateReorderPos,
  type DefaultSupplierResult,
  type PurchaseOrder,
  type ReorderItem,
  type ReorderList,
  type ReorderPosResult,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { DomainException } from '../../../../common/domain-exception.js';
import { staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import type { IPurchaseOrderView } from '../../application/purchase-order.types.js';
import { ReorderService } from '../../application/reorder.service.js';
import type { IReorderItemView, IReorderPosResultView } from '../../application/reorder.types.js';
import { ITEM_NOT_ACTIVE_MESSAGE } from '../../domain/purchase-order.errors.js';

const REORDER_PO_SCOPE = 'purchasing:reorder-po';
const MISSING_IDEMPOTENCY_KEY_MESSAGE = 'ต้องมี Idempotency-Key';

@ApiTags('purchasing')
@Controller('purchasing/reorder')
export class ReorderController {
  public constructor(
    private readonly reorderService: ReorderService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'List stock items that need reordering (low/out or open restock request)',
    description: `${staffAccess('purchasing:manage')} Excludes items already on a draft or sent PO; ordered by name.`,
  })
  @ApiEnvelopedOk(ReorderListSchema)
  public async list(): Promise<ReorderList> {
    const result = await this.reorderService.list();
    return {
      items: result.items.map((item) => this.toItemResponse(item)),
    };
  }

  @Post('po')
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Create one draft PO per default supplier from checked reorder lines',
    description:
      `${staffAccess('purchasing:manage')} Requires a UUID Idempotency-Key header. ` +
      'Replaying the same key and body returns the stored result; reusing the key with a different body returns 409 IDEMPOTENCY_KEY_REUSED.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: true, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CreateReorderPosSchema) })
  @ApiEnvelopedCreated(ReorderPosResultSchema)
  public async createPos(
    @Body() body: unknown,
    @Headers('idempotency-key') header: string | undefined,
  ): Promise<ReorderPosResult> {
    const key = this.requireIdempotencyKey(header);
    const parsed = CreateReorderPosSchema.parse(body);
    const hash = requestHash(parsed);
    const gate = await this.idempotency.begin<ReorderPosResult>({ scope: REORDER_PO_SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.createNewPos(parsed, key, hash);
  }

  @Put('items/:itemId/supplier')
  @RequirePermissions('purchasing:manage')
  @ApiOperation({
    summary: 'Set an active item default supplier from the reorder screen',
    description: `${staffAccess('purchasing:manage')} Rejects inactive or unknown item/supplier with 400 VALIDATION_ERROR.`,
  })
  @ApiParam({ name: 'itemId', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(SetDefaultSupplierSchema) })
  @ApiEnvelopedOk(DefaultSupplierResultSchema)
  public async setDefaultSupplier(
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ): Promise<DefaultSupplierResult> {
    const parsedItemId = this.requireItemUuid(itemId);
    const parsedBody = SetDefaultSupplierSchema.parse(body);
    return await this.reorderService.setDefaultSupplier(parsedItemId, parsedBody.supplierId);
  }

  private requireIdempotencyKey(header: string | undefined): string {
    const key = idempotencyKey(header);
    if (key === null) {
      throw new DomainException('VALIDATION_ERROR', MISSING_IDEMPOTENCY_KEY_MESSAGE, 400);
    }
    return key;
  }

  private async createNewPos(parsed: CreateReorderPos, key: string, hash: string): Promise<ReorderPosResult> {
    try {
      const result = this.toPosResultResponse(await this.reorderService.createPos(parsed));
      await this.idempotency.finish({ scope: REORDER_PO_SCOPE, key, hash, body: result });
      return result;
    } catch (error) {
      await this.idempotency.cancel(REORDER_PO_SCOPE, key);
      throw error;
    }
  }

  private requireItemUuid(itemId: string): string {
    const parsed = UuidSchema.safeParse(itemId);
    if (!parsed.success) throw new DomainException('VALIDATION_ERROR', ITEM_NOT_ACTIVE_MESSAGE, 400);
    return parsed.data;
  }

  private toPosResultResponse(result: IReorderPosResultView): ReorderPosResult {
    return {
      orders: result.orders.map((order) => this.toOrderResponse(order)),
      unassigned: result.unassigned,
      alreadyOrdered: result.alreadyOrdered,
    };
  }

  private toOrderResponse(order: IPurchaseOrderView): PurchaseOrder {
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

  private toItemResponse(item: IReorderItemView): ReorderItem {
    return {
      inventoryItemId: item.inventoryItemId,
      name: item.name,
      category: item.category,
      unit: item.unit,
      containerName: item.containerName,
      containerSize: item.containerSize,
      purchaseUnit: item.purchaseUnit,
      unitsPerPurchase: item.unitsPerPurchase,
      quantityOnHand: item.quantityOnHand,
      lowStockThreshold: item.lowStockThreshold,
      averageCost: item.averageCost,
      defaultSupplierId: item.defaultSupplierId,
      reason: item.reason,
      request: item.request
        ? {
            requestedAt: item.request.requestedAt.toISOString(),
            requestedByName: item.request.requestedByName,
            note: item.request.note,
          }
        : null,
      suggestedQty: item.suggestedQty,
    };
  }
}
