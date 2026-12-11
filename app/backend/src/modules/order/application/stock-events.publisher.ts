import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { MENU_AVAILABILITY_CHANGED, STOCK_LOW } from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { StockChange, StockCrossing } from '../../inventory/domain/stock-ledger.types.js';
import { MenuCatalogService } from '../../menu/application/menu-catalog.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';

/**
 * Publishes stock.low and menu.availability_changed after commit (BRIEF-090 P-1, P-8, P-9, P-16).
 * Uses plain reads only and catches/warns every error so a committed write never fails here.
 */
@Injectable()
export class StockEventsPublisher implements OnModuleInit {
  private readonly logger = new Logger(StockEventsPublisher.name);

  public constructor(
    private readonly stockAvailability: StockAvailabilityService,
    private readonly menu: MenuCatalogService,
    private readonly notifications: NotificationsService,
    private readonly clock: Clock,
  ) {}

  public onModuleInit(): void {
    // BRIEF-094 P-11: both callbacks run after inventory's commit and never throw (each catches and warns).
    this.stockAvailability.registerChangeSink({
      itemChanged: (inventoryItemId) => this.publishByInventoryItems([inventoryItemId]),
      stockChanged: (change) => this.publish(change),
    });
  }

  public async publish(change: StockChange, skipMenuItemId?: string): Promise<void> {
    try {
      this.emitLowEvents(change.crossings);
      await this.emitZeroCrossings(change.crossings, skipMenuItemId);
    } catch (error) {
      this.logger.warn(`stock event publish failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }

  public async publishItems(menuItemIds: readonly string[]): Promise<void> {
    try {
      await this.emitItems([...new Set(menuItemIds)]);
    } catch (error) {
      this.logger.warn(`menu availability publish failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }

  private async publishByInventoryItems(inventoryItemIds: readonly string[]): Promise<void> {
    try {
      await this.emitAffectedMenuItems(inventoryItemIds);
    } catch (error) {
      this.logger.warn(`stock item edit publish failed: ${error instanceof Error ? error.message : 'error'}`);
    }
  }

  private emitLowEvents(crossings: readonly StockCrossing[]): void {
    for (const crossing of crossings) {
      const status = this.lowStatusOf(crossing);
      if (!status) continue;
      this.notifications.emitToStaff(STOCK_LOW, {
        inventoryItemId: crossing.inventoryItemId,
        name: crossing.name,
        quantityOnHand: crossing.after,
        lowStockThreshold: crossing.lowStockThreshold,
        status,
      });
    }
  }

  // P-8: all active A/B items emit out (before > 0 -> after <= 0) or low (after > 0, crossed threshold downward).
  private lowStatusOf(crossing: StockCrossing): 'low' | 'out' | null {
    if (!crossing.lowTracked) return null;
    const before = this.toThousandths(crossing.before);
    const after = this.toThousandths(crossing.after);
    if (before > 0 && after <= 0) return 'out';
    if (after <= 0 || crossing.lowStockThreshold === null) return null;
    const threshold = this.toThousandths(crossing.lowStockThreshold);
    if (before > threshold && after <= threshold) return 'low';
    return null;
  }

  private async emitZeroCrossings(crossings: readonly StockCrossing[], skipMenuItemId?: string): Promise<void> {
    const itemIds = crossings
      .filter((crossing) => crossing.auto86Tracked && this.crossedZero(crossing))
      .map((crossing) => crossing.inventoryItemId);
    if (itemIds.length === 0) return;
    await this.emitAffectedMenuItems(itemIds, skipMenuItemId);
  }

  private crossedZero(crossing: StockCrossing): boolean {
    const before = this.toThousandths(crossing.before);
    const after = this.toThousandths(crossing.after);
    return (before > 0 && after <= 0) || (before <= 0 && after > 0);
  }

  private async emitAffectedMenuItems(inventoryItemIds: readonly string[], skipMenuItemId?: string): Promise<void> {
    const variantIds = await this.stockAvailability.variantsUsing(inventoryItemIds);
    if (variantIds.length === 0) return;
    // P-9: plain read without lock, after commit.
    const lookup = await this.menu.getOrderable(variantIds, this.clock.now());
    const menuItemIds = [...new Set(lookup.found.map((variant) => variant.menuItemId))].filter(
      (id) => id !== skipMenuItemId,
    );
    await this.emitItems(menuItemIds);
  }

  private async emitItems(menuItemIds: readonly string[]): Promise<void> {
    for (const menuItemId of menuItemIds) {
      const item = await this.menu.getItem(menuItemId);
      this.notifications.emitToStaff(MENU_AVAILABILITY_CHANGED, {
        menuItemId: item.id,
        name: item.name,
        isAvailable: item.availableNow,
        reason: item.unavailableReason,
        autoVoided: [],
        notVoided: [],
      });
    }
  }

  private toThousandths(value: string): number {
    const negative = value.startsWith('-');
    const unsigned = negative ? value.slice(1) : value;
    const [whole = '0', fraction = ''] = unsigned.split('.');
    const scaled = Number(whole) * 1_000 + Number(fraction.padEnd(3, '0').slice(0, 3));
    return negative ? -scaled : scaled;
  }
}
