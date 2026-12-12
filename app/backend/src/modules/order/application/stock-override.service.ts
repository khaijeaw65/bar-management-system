import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateStockOverrideRequest, MenuItem, StockOverride, StockOverrideList } from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { CreateOverrideResult } from '../../inventory/domain/stock-availability.types.js';
import { MenuCatalogService } from '../../menu/application/menu-catalog.service.js';
import { StockEventsPublisher } from './stock-events.publisher.js';

/**
 * Staff override ("ยังมีของ") transaction owner (BRIEF-090 P-10, P-11, P-15).
 * Lives in OrderModule next to SoldOutService so both take menu_item before inventory_item locks.
 */
@Injectable()
export class StockOverrideService {
  private readonly logger = new Logger(StockOverrideService.name);

  public constructor(
    private readonly menu: MenuCatalogService,
    private readonly stockAvailability: StockAvailabilityService,
    private readonly stockEvents: StockEventsPublisher,
    private readonly clock: Clock,
  ) {}

  public async create(input: CreateStockOverrideRequest, staffId: string): Promise<StockOverrideList> {
    const item = await this.menu.getItem(input.menuItemId);
    const result = await this.applyOverride(item, staffId, input.claimedQty);
    await this.announceIfInserted(item.id, staffId, result);
    return this.toOverrideList(item.id, result.overrides);
  }

  private toOverrideList(menuItemId: string, overrides: StockOverride[]): StockOverrideList {
    return { menuItemId, overrides };
  }

  // P-10: share-lock menu_item first (same menu -> stock order as placement and 86), then create overrides.
  @Transactional()
  private async applyOverride(
    item: MenuItem,
    staffId: string,
    claimedQty?: string,
  ): Promise<CreateOverrideResult> {
    const variantIds = item.variants.map((variant) => variant.id);
    if (variantIds.length === 0) {
      return { overrides: [], insertedItemIds: [], systemQty: [], claimedQty: null };
    }
    await this.menu.getOrderable(variantIds, this.clock.now(), { lock: 'share' });
    const pairs = item.variants
      .filter((variant) => variant.isAvailable)
      .map((variant) => ({ variantId: variant.id, menuItemId: item.id }));
    return await this.stockAvailability.createOverride({ menuItemId: item.id, pairs, staffId, claimedQty });
  }

  // P-10 & P-15 (DR-056 / BRIEF-114 P-2): after commit, emit availability for every menu using the inserted
  // ingredients and log stock.override only when at least one row was inserted. Publish failures never fail the 200.
  private async announceIfInserted(
    menuItemId: string,
    staffId: string,
    result: CreateOverrideResult,
  ): Promise<void> {
    if (result.insertedItemIds.length === 0) return;
    await this.publishInserted(result.insertedItemIds);
    this.logger.log(
      `stock.override ${JSON.stringify({
        menuItemId,
        itemIds: result.insertedItemIds,
        staffId,
        systemQty: result.systemQty,
        claimedQty: result.claimedQty,
      })}`,
    );
  }

  private async publishInserted(insertedItemIds: readonly string[]): Promise<void> {
    try {
      await this.stockEvents.publishByInventoryItems(insertedItemIds);
    } catch (error) {
      this.logger.warn(`stock.override publish failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }
}
