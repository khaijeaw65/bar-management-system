import { Injectable } from '@nestjs/common';
import type { StockOverride } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import {
  IStockAvailabilityRepository,
  type IBlockedVariantIngredient,
  type IStockOverrideRecord,
} from '../domain/ports/stock-availability.repository.port.js';
import {
  IStockLedgerRepository,
  type ILedgerItem,
} from '../domain/ports/stock-ledger.repository.port.js';
import type {
  BlockedIngredient,
  CreateOverrideCommand,
  CreateOverrideResult,
  OverrideResolution,
  StockChangeSink,
  VariantMenuPair,
} from '../domain/stock-availability.types.js';
import { settleClaim } from '../domain/count-math.js';
import type { ICountResolution, IOverrideSettlement, IOverrideToSettle } from '../domain/stock-count.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { fromThousandths, toThousandths } from '../domain/stock-quantity.js';

/** Derived stock availability, override writes, and sink registration (BRIEF-090 P-1, P-4, P-10, P-11, P-16). */
@Injectable()
export class StockAvailabilityService {
  private changeSink: StockChangeSink | null = null;

  public constructor(
    private readonly availabilityRepository: IStockAvailabilityRepository,
    private readonly ledgerRepository: IStockLedgerRepository,
  ) {}

  public registerChangeSink(sink: StockChangeSink): void {
    this.changeSink = sink;
  }

  public async notifyItemChanged(inventoryItemId: string): Promise<void> {
    await this.invokeSink((sink) => sink.itemChanged(inventoryItemId));
  }

  /** BRIEF-094 P-11: after commit only — stock moved by an open, an undo or an adjustment. */
  public async notifyStockChanged(change: StockChange): Promise<void> {
    await this.invokeSink((sink) => sink.stockChanged(change));
  }

  /** BRIEF-094 P-3: joins the caller's transaction, which holds the item lock (P-5). */
  public async resolveOverridesAtOpen(resolution: OverrideResolution): Promise<void> {
    await this.availabilityRepository.resolveOpenOverrides(resolution);
  }

  /** BRIEF-094 P-4: joins the caller's transaction, which holds the item lock (P-5). */
  public async reopenOverridesOf(openId: string): Promise<void> {
    await this.availabilityRepository.reopenOverridesResolvedBy(openId);
  }

  /**
   * BRIEF-096 P-5 (L2): every open claim on a counted item becomes met / unmet, measured from the claim. Joins
   * the caller's transaction, which holds the item locks (BRIEF-094 P-5).
   */
  public async resolveOverridesAtCount(resolution: ICountResolution): Promise<void> {
    const open = await this.availabilityRepository.findOpenOverridesOfItems(
      resolution.lines.map((line) => line.inventoryItemId),
    );
    const settlements = this.buildCountSettlements(resolution, open);
    await this.availabilityRepository.settleOverridesAtCount(resolution.countId, settlements);
  }

  /** One unlocked query per call, grouped by variantId (P-4). */
  public async blockedFor(pairs: readonly VariantMenuPair[]): Promise<Map<string, BlockedIngredient[]>> {
    const rows = await this.loadBlockedRows(pairs);
    return this.groupByVariant(rows);
  }

  public async variantsUsing(inventoryItemIds: readonly string[]): Promise<string[]> {
    return await this.availabilityRepository.findVariantIdsUsing(inventoryItemIds);
  }

  /**
   * Joins the caller's transaction (no @Transactional here, P-10). Locks recipe items FOR UPDATE in id order,
   * reads uncleared claims per ingredient after the lock (DR-056 / BRIEF-114 P-1), inserts one row per
   * depleted ingredient with none, and returns all uncleared claims for those ingredients.
   */
  public async createOverride(command: CreateOverrideCommand): Promise<CreateOverrideResult> {
    const locked = await this.lockRecipeItems(command.pairs);
    const existing = await this.findUnclearedForLocked(locked);
    return await this.insertAndReadOverrides(command, locked, existing);
  }

  private buildCountSettlements(
    resolution: ICountResolution,
    open: readonly IOverrideToSettle[],
  ): IOverrideSettlement[] {
    const lines = new Map(resolution.lines.map((line) => [line.inventoryItemId, line]));
    return open.flatMap((override) => {
      const line = lines.get(override.inventoryItemId);
      if (!line) return [];
      const settled = settleClaim({
        claimedQty: override.claimedQty,
        systemQtyAtClaim: override.systemQty,
        frozenSystemQty: line.frozenSystemQty,
        countedQty: line.countedQty,
      });
      return [{ id: override.id, status: settled.status, unmetQty: settled.unmetQty }];
    });
  }

  private async invokeSink(call: (sink: StockChangeSink) => Promise<void> | void): Promise<void> {
    if (!this.changeSink) return;
    await call(this.changeSink);
  }

  private async loadBlockedRows(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]> {
    if (pairs.length === 0) return [];
    return await this.availabilityRepository.findBlockedIngredients(pairs);
  }

  private groupByVariant(rows: readonly IBlockedVariantIngredient[]): Map<string, BlockedIngredient[]> {
    const grouped = new Map<string, BlockedIngredient[]>();
    for (const row of rows) {
      const list = grouped.get(row.variantId) ?? [];
      list.push(this.toBlockedIngredient(row));
      grouped.set(row.variantId, list);
    }
    return grouped;
  }

  private toBlockedIngredient(row: IBlockedVariantIngredient): BlockedIngredient {
    return {
      inventoryItemId: row.inventoryItemId,
      name: row.name,
      containerName: row.containerName,
      containerSize: row.containerSize,
      unit: row.unit,
    };
  }

  private async lockRecipeItems(pairs: readonly VariantMenuPair[]): Promise<ILedgerItem[]> {
    const variantIds = [...new Set(pairs.map((pair) => pair.variantId))].sort();
    if (variantIds.length === 0) return [];
    const uses = await this.ledgerRepository.recipeUsesFor(variantIds);
    const itemIds = [...new Set(uses.map((use) => use.inventoryItemId))].sort();
    if (itemIds.length === 0) return [];
    return await this.ledgerRepository.lockItems(itemIds);
  }

  private newBlockingItems(locked: readonly ILedgerItem[], existing: readonly IStockOverrideRecord[]): ILedgerItem[] {
    const openIds = new Set(existing.map((row) => row.inventoryItemId));
    return locked.filter((item) => this.isAuto86Depleted(item) && !openIds.has(item.id));
  }

  private isAuto86Depleted(item: ILedgerItem): boolean {
    if (item.category === 'C' || !item.isActive || !item.auto86Enabled) return false;
    return toThousandths(item.quantityOnHand) <= 0;
  }

  private async findUnclearedForLocked(locked: readonly ILedgerItem[]): Promise<IStockOverrideRecord[]> {
    const itemIds = locked.map((item) => item.id);
    if (itemIds.length === 0) return [];
    return await this.availabilityRepository.findUnclearedOverridesForItems(itemIds);
  }

  private async insertAndReadOverrides(
    command: CreateOverrideCommand,
    locked: readonly ILedgerItem[],
    existing: readonly IStockOverrideRecord[],
  ): Promise<CreateOverrideResult> {
    const blocking = this.newBlockingItems(locked, existing);
    if (blocking.length === 0) {
      return {
        overrides: existing.map((row) => this.toOverrideDto(row)),
        insertedItemIds: [],
        systemQty: [],
        claimedQty: null,
      };
    }
    const claimedQty = this.resolveClaimedQty(command.claimedQty, blocking.length);
    await this.availabilityRepository.insertOverrides(
      blocking.map((item) => ({
        inventoryItemId: item.id,
        menuItemId: command.menuItemId,
        staffId: command.staffId,
        systemQty: item.quantityOnHand,
        claimedQty,
      })),
    );
    const open = await this.findUnclearedForLocked(locked);
    return {
      overrides: open.map((row) => this.toOverrideDto(row)),
      insertedItemIds: blocking.map((item) => item.id),
      systemQty: blocking.map((item) => item.quantityOnHand),
      claimedQty,
    };
  }

  // P-11: claimedQty is allowed only when exactly one ingredient blocks this menu item.
  private resolveClaimedQty(claimedQty: string | undefined, blockingCount: number): string | null {
    if (claimedQty === undefined) return null;
    if (blockingCount > 1) {
      throw new DomainException('VALIDATION_ERROR', 'ระบุจำนวนคงเหลือได้เมื่อมีวัตถุดิบหมดเพียง 1 รายการ', 400);
    }
    return fromThousandths(toThousandths(claimedQty));
  }

  private toOverrideDto(row: IStockOverrideRecord): StockOverride {
    return {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      systemQty: row.systemQty,
      claimedQty: row.claimedQty,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
