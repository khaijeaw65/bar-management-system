import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  DefaultSupplierResultSchema,
  ReorderListSchema,
  SetDefaultSupplierSchema,
  UuidSchema,
  type DefaultSupplierResult,
  type ReorderItem,
  type ReorderList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { DomainException } from '../../../../common/domain-exception.js';
import { staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ReorderService } from '../../application/reorder.service.js';
import type { IReorderItemView } from '../../application/reorder.types.js';
import { ITEM_NOT_ACTIVE_MESSAGE } from '../../domain/purchase-order.errors.js';

@ApiTags('purchasing')
@Controller('purchasing/reorder')
export class ReorderController {
  public constructor(private readonly reorderService: ReorderService) {}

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

  private requireItemUuid(itemId: string): string {
    const parsed = UuidSchema.safeParse(itemId);
    if (!parsed.success) throw new DomainException('VALIDATION_ERROR', ITEM_NOT_ACTIVE_MESSAGE, 400);
    return parsed.data;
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
