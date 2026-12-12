import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateInventoryItem, InventoryItemListQuery, InventoryUnit, UpdateInventoryItem } from '@bar/contracts';
import { ClsService } from 'nestjs-cls';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { PermissionResolver } from '../../iam/application/permission-resolver.service.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import { StockItemNameTakenError } from '../domain/stock-item.errors.js';
import type {
  ISinceOpen,
  IStockItem,
  IStockItemEditOutcome,
  IStockItemFields,
  IStockList,
  IStockListItem,
  IStockOpening,
} from '../domain/stock-item.types.js';
import { toThousandths } from '../domain/stock-quantity.js';
import { StockAvailabilityService } from './stock-availability.service.js';

@Injectable()
export class StockItemService {
  public constructor(
    private readonly stockItemRepository: IStockItemRepository,
    private readonly cls: ClsService,
    private readonly stockAvailability: StockAvailabilityService,
    private readonly permissionResolver: PermissionResolver,
    private readonly clock: Clock,
  ) {}

  // The name clash is translated here, after the failed transaction has rolled back (TX-3).
  public async create(input: CreateInventoryItem): Promise<IStockItem> {
    try {
      return await this.createWithOpening(input);
    } catch (error) {
      throw this.translateNameClash(error);
    }
  }

  public async update(id: string, input: UpdateInventoryItem): Promise<IStockItem> {
    const outcome = await this.runUpdate(id, input);
    await this.notifyIfFlipped(outcome);
    return outcome.item;
  }

  // P-16: split public -> private @Transactional so the sink runs after commit.
  public async archive(id: string): Promise<IStockItem> {
    const outcome = await this.archiveLocked(id);
    await this.notifyIfFlipped(outcome);
    return outcome.item;
  }

  // P-2 / P-3: the list as this caller may read it — cost only with inventory:manage — with each open container.
  public async listFor(staffId: string, query: InventoryItemListQuery): Promise<IStockList> {
    const items = await this.stockItemRepository.list(query);
    const sinceOpen = await this.stockItemRepository.sinceOpenFor(items.map((item) => item.id));
    const showCost = await this.canSeeCost(staffId);
    return { items: this.withSinceOpen(items, sinceOpen), showCost };
  }

  // DR-048 A1: the same resolver and cache PermissionsGuard uses, so the cost rule follows any IAM change at once.
  private async canSeeCost(staffId: string): Promise<boolean> {
    const held = await this.permissionResolver.effectiveFor(staffId, this.clock.now());
    return held.has('inventory:manage');
  }

  private withSinceOpen(items: IStockItem[], sinceOpen: Map<string, ISinceOpen>): IStockListItem[] {
    return items.map((item) => ({ ...item, sinceOpen: sinceOpen.get(item.id) ?? null }));
  }

  private async runUpdate(id: string, input: UpdateInventoryItem): Promise<IStockItemEditOutcome> {
    try {
      return await this.updateEditable(id, input);
    } catch (error) {
      throw this.translateNameClash(error);
    }
  }

  // P-11: the item and its opening row commit together or not at all.
  @Transactional()
  private async createWithOpening(input: CreateInventoryItem): Promise<IStockItem> {
    const opening = this.buildOpening(input);
    const item = await this.stockItemRepository.insert(this.buildFields(input), opening);
    await this.recordOpening(item.id, opening);
    return item;
  }

  // The row lock holds the archived and unit checks true until the save (P-8 order: 404 → archived → unit → name).
  @Transactional()
  private async updateEditable(id: string, input: UpdateInventoryItem): Promise<IStockItemEditOutcome> {
    const current = await this.getLockedItem(id);
    this.verifyActive(current);
    await this.verifyUnitChange(current, input.unit);
    const updated = await this.stockItemRepository.update(id, this.buildFields(input));
    return { item: updated, notifyAvailability: this.trackedStateFlippedAtZero(current, updated) };
  }

  @Transactional()
  private async archiveLocked(id: string): Promise<IStockItemEditOutcome> {
    const current = await this.getLockedItem(id);
    const archived = await this.deactivate(current);
    return { item: archived, notifyAvailability: this.trackedStateFlippedAtZero(current, archived) };
  }

  // P-16: notify only when auto-86 tracked state changed AND locked quantity_on_hand <= 0.
  private trackedStateFlippedAtZero(before: IStockItem, after: IStockItem): boolean {
    if (toThousandths(before.quantityOnHand) > 0) return false;
    return this.isAuto86Tracked(before) !== this.isAuto86Tracked(after);
  }

  private isAuto86Tracked(item: IStockItem): boolean {
    return item.category !== 'C' && item.isActive && item.auto86Enabled;
  }

  private async notifyIfFlipped(outcome: IStockItemEditOutcome): Promise<void> {
    if (!outcome.notifyAvailability) return;
    await this.stockAvailability.notifyItemChanged(outcome.item.id);
  }

  private buildOpening(input: CreateInventoryItem): IStockOpening | null {
    const { openingQty, openingUnitCost } = input;
    if (openingQty === undefined || Number(openingQty) <= 0) return null;
    // The contract already refuses this pair (P-5 rule 6); kept as the service's own guard, which also narrows the type.
    if (openingUnitCost === undefined || openingUnitCost === null) {
      throw new DomainException('VALIDATION_ERROR', 'กรุณากรอกต้นทุนต่อหน่วยของยอดยกมา', 400);
    }
    return { quantity: openingQty, unitCost: openingUnitCost };
  }

  private buildFields(input: UpdateInventoryItem): IStockItemFields {
    return {
      name: input.name,
      category: input.category,
      unit: input.unit,
      containerName: input.containerName,
      containerSize: input.containerSize,
      lowStockThreshold: input.lowStockThreshold,
      auto86Enabled: input.auto86Enabled,
      purchaseUnit: input.purchaseUnit,
      unitsPerPurchase: input.unitsPerPurchase,
    };
  }

  private async recordOpening(inventoryItemId: string, opening: IStockOpening | null): Promise<void> {
    if (!opening) return;
    await this.stockItemRepository.insertOpeningTransaction({
      inventoryItemId,
      quantity: opening.quantity,
      unitCost: opening.unitCost,
      actorId: this.actorId(),
    });
  }

  private async getLockedItem(id: string): Promise<IStockItem> {
    const item = await this.stockItemRepository.lockById(id);
    if (!item) throw new DomainException('NOT_FOUND', 'ไม่พบรายการสต็อก', 404);
    return item;
  }

  private verifyActive(item: IStockItem): void {
    if (!item.isActive) throw new DomainException('INVENTORY_ITEM_ARCHIVED', 'รายการนี้ปิดใช้งานแล้ว', 409);
  }

  private async verifyUnitChange(item: IStockItem, unit: InventoryUnit): Promise<void> {
    if (item.unit === unit) return;
    if (await this.stockItemRepository.isUsedInRecipe(item.id)) {
      throw new DomainException('INVENTORY_UNIT_IN_USE', 'เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู', 409);
    }
  }

  // Archiving twice is safe: an archived item comes back as it is.
  private async deactivate(item: IStockItem): Promise<IStockItem> {
    if (!item.isActive) return item;
    return await this.stockItemRepository.archive(item.id);
  }

  private translateNameClash(error: unknown): unknown {
    if (error instanceof StockItemNameTakenError) {
      return new DomainException('INVENTORY_ITEM_NAME_TAKEN', 'ชื่อนี้มีอยู่แล้ว', 409);
    }
    return error;
  }

  // inventory_transaction is not a BaseEntity, so AuditSubscriber does not stamp it (P-11).
  private actorId(): string | null {
    const userId: unknown = this.cls.get('userId');
    if (typeof userId !== 'string' || userId.length === 0) return null;
    return userId;
  }
}
