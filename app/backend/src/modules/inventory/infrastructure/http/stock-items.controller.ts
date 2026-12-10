import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CreateInventoryItemSchema,
  InventoryItemListQuerySchema,
  InventoryItemListSchema,
  InventoryItemSchema,
  UpdateInventoryItemSchema,
  UuidSchema,
  type CreateInventoryItem,
  type InventoryItem,
  type InventoryItemList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { StockItemService } from '../../application/stock-item.service.js';
import type { IStockItem } from '../../domain/stock-item.types.js';

const SCOPE = 'inventory-item';
const NOT_FOUND = 'ไม่พบรายการสต็อก';

@ApiTags('inventory')
@Controller('inventory/items')
export class StockItemsController {
  public constructor(
    private readonly stockItemService: StockItemService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Active stock items with their status',
    description:
      `${staffAccess('inventory:manage')} Ordered by name, at most 500 rows, no cursor. ` +
      '`status=low` = low or out (category C never). `q`: case-insensitive substring on the name.',
  })
  @ApiQuery({ name: 'category', required: false, schema: zodToOpenApi(InventoryItemListQuerySchema.shape.category) })
  @ApiQuery({ name: 'status', required: false, schema: zodToOpenApi(InventoryItemListQuerySchema.shape.status) })
  @ApiQuery({ name: 'q', required: false, schema: zodToOpenApi(InventoryItemListQuerySchema.shape.q) })
  @ApiEnvelopedOk(InventoryItemListSchema)
  public async list(@Query() query: unknown): Promise<InventoryItemList> {
    const items = await this.stockItemService.list(InventoryItemListQuerySchema.parse(query));
    return items.map((item) => this.toResponse(item));
  }

  @Post()
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Add a stock item, with its opening stock',
    description:
      `${staffAccess('inventory:manage')} Optional Idempotency-Key (DR-017): a replay returns the same item. ` +
      'Opening stock > 0 needs its cost per base unit and writes one `opening` transaction.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CreateInventoryItemSchema) })
  @ApiEnvelopedCreated(InventoryItemSchema)
  public async create(@Body() body: unknown, @Headers('idempotency-key') header: string | undefined): Promise<InventoryItem> {
    const parsed = CreateInventoryItemSchema.parse(body);
    const key = idempotencyKey(header);
    const hash = requestHash(parsed);
    const gate = await this.idempotency.begin<InventoryItem>({ scope: SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.createNew(parsed, key, hash);
  }

  @Patch(':id')
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Edit a stock item (whole form)',
    description:
      `${staffAccess('inventory:manage')} Stock on hand and average cost never change here. ` +
      'Archived → 409 INVENTORY_ITEM_ARCHIVED; a unit change while a recipe uses the item → 409 INVENTORY_UNIT_IN_USE.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(UpdateInventoryItemSchema) })
  @ApiEnvelopedOk(InventoryItemSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<InventoryItem> {
    const parsed = UpdateInventoryItemSchema.parse(body);
    const item = await this.stockItemService.update(requireUuid(id, NOT_FOUND), parsed);
    return this.toResponse(item);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('inventory:manage')
  @ApiOperation({
    summary: 'Archive a stock item',
    description: `${staffAccess('inventory:manage')} Soft delete (NEST-50). Archiving again returns the same item.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(InventoryItemSchema)
  public async archive(@Param('id') id: string): Promise<InventoryItem> {
    return this.toResponse(await this.stockItemService.archive(requireUuid(id, NOT_FOUND)));
  }

  private async createNew(parsed: CreateInventoryItem, key: string | null, hash: string): Promise<InventoryItem> {
    try {
      const item = this.toResponse(await this.stockItemService.create(parsed));
      await this.idempotency.finish({ scope: SCOPE, key, hash, body: item });
      return item;
    } catch (error) {
      await this.idempotency.cancel(SCOPE, key);
      throw error;
    }
  }

  private toResponse(item: IStockItem): InventoryItem {
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      containerName: item.containerName,
      containerSize: item.containerSize,
      quantityOnHand: item.quantityOnHand,
      lowStockThreshold: item.lowStockThreshold,
      auto86Enabled: item.auto86Enabled,
      purchaseUnit: item.purchaseUnit,
      unitsPerPurchase: item.unitsPerPurchase,
      averageCost: item.averageCost,
      isActive: item.isActive,
      status: item.status,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }
}
