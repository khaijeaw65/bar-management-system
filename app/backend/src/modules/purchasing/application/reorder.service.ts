import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreateReorderPos, PurchaseOrderLineInput } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { StockItemSupplierService } from '../../inventory/application/stock-item-supplier.service.js';
import { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import { IReorderQuery, type IReorderCandidate, type IReorderLineState } from '../domain/ports/reorder.query.port.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import { ITEM_NOT_ACTIVE_MESSAGE, SUPPLIER_NOT_ACTIVE_MESSAGE } from '../domain/purchase-order.errors.js';
import { computeSuggestedQty } from '../domain/reorder-math.js';
import { PurchaseOrderService } from './purchase-order.service.js';
import type { IPurchaseOrderView } from './purchase-order.types.js';
import type {
  IClassifiedReorderLines,
  IDefaultSupplierView,
  IReorderItemView,
  IReorderListView,
  IReorderPosResultView,
  ISupplierLineGroup,
} from './reorder.types.js';

@Injectable()
export class ReorderService {
  private readonly logger = new Logger(ReorderService.name);

  public constructor(
    private readonly reorderQuery: IReorderQuery,
    private readonly purchaseOrderService: PurchaseOrderService,
    private readonly supplierRepository: ISupplierRepository,
    private readonly itemReader: IPoItemReader,
    private readonly stockItemSupplierService: StockItemSupplierService,
  ) {}

  public async list(): Promise<IReorderListView> {
    const candidates = await this.reorderQuery.list();
    return this.buildListView(candidates);
  }

  public async createPos(input: CreateReorderPos): Promise<IReorderPosResultView> {
    const result = await this.createPosInTx(input);
    this.logCreatedOrders(result.orders);
    return result;
  }

  public async setDefaultSupplier(itemId: string, supplierId: string): Promise<IDefaultSupplierView> {
    await this.requireActiveItem(itemId);
    await this.requireActiveSupplier(supplierId);
    await this.stockItemSupplierService.setDefaultSupplier(itemId, supplierId);
    return this.buildDefaultSupplierView(itemId, supplierId);
  }

  @Transactional()
  private async createPosInTx(input: CreateReorderPos): Promise<IReorderPosResultView> {
    // READ COMMITTED (default): lock first so a concurrent tap finishes committing before we read line states.
    await this.reorderQuery.lockReorderPo();
    const statesById = await this.loadLockedLineStates(input.lines);
    const classified = this.classifyLines(input.lines, statesById);
    const orders = await this.saveGroupedOrders(classified.groups);
    return { orders, unassigned: classified.unassigned, alreadyOrdered: classified.alreadyOrdered };
  }

  private async loadLockedLineStates(
    lines: readonly PurchaseOrderLineInput[],
  ): Promise<ReadonlyMap<string, IReorderLineState>> {
    const ids = lines.map((line) => line.inventoryItemId);
    const rows = await this.reorderQuery.readLineStates(ids);
    return new Map(rows.map((row) => [row.inventoryItemId, row]));
  }

  private classifyLines(
    lines: readonly PurchaseOrderLineInput[],
    statesById: ReadonlyMap<string, IReorderLineState>,
  ): IClassifiedReorderLines {
    const groupsBySupplier = new Map<string, ISupplierLineGroup>();
    const unassigned: string[] = [];
    const alreadyOrdered: string[] = [];
    for (const line of lines) {
      const state = this.requireActiveLineState(line.inventoryItemId, statesById);
      this.placeLine({ line, state, groupsBySupplier, unassigned, alreadyOrdered });
    }
    return { groups: this.sortGroups(groupsBySupplier), unassigned, alreadyOrdered };
  }

  private requireActiveLineState(
    itemId: string,
    statesById: ReadonlyMap<string, IReorderLineState>,
  ): IReorderLineState {
    const state = statesById.get(itemId);
    if (!state || !state.isActive) {
      throw new DomainException('VALIDATION_ERROR', ITEM_NOT_ACTIVE_MESSAGE, 400);
    }
    return state;
  }

  private placeLine(ctx: {
    line: PurchaseOrderLineInput;
    state: IReorderLineState;
    groupsBySupplier: Map<string, ISupplierLineGroup>;
    unassigned: string[];
    alreadyOrdered: string[];
  }): void {
    if (ctx.state.hasOpenPo) {
      ctx.alreadyOrdered.push(ctx.line.inventoryItemId);
      return;
    }
    if (!ctx.state.defaultSupplierId || !ctx.state.defaultSupplierActive || !ctx.state.defaultSupplierName) {
      ctx.unassigned.push(ctx.line.inventoryItemId);
      return;
    }
    const supplier = { supplierId: ctx.state.defaultSupplierId, supplierName: ctx.state.defaultSupplierName };
    this.appendToGroup(ctx.groupsBySupplier, supplier, ctx.line);
  }

  private appendToGroup(
    groupsBySupplier: Map<string, ISupplierLineGroup>,
    supplier: Pick<ISupplierLineGroup, 'supplierId' | 'supplierName'>,
    line: PurchaseOrderLineInput,
  ): void {
    const existing = groupsBySupplier.get(supplier.supplierId);
    if (existing) {
      existing.lines.push(line);
      return;
    }
    groupsBySupplier.set(supplier.supplierId, { ...supplier, lines: [line] });
  }

  private sortGroups(groupsBySupplier: ReadonlyMap<string, ISupplierLineGroup>): ISupplierLineGroup[] {
    return [...groupsBySupplier.values()].sort(
      (left, right) =>
        left.supplierName.localeCompare(right.supplierName, 'th') || left.supplierId.localeCompare(right.supplierId),
    );
  }

  private async saveGroupedOrders(groups: readonly ISupplierLineGroup[]): Promise<IPurchaseOrderView[]> {
    const orders: IPurchaseOrderView[] = [];
    // Bounded by the number of suppliers in the request (accepted under NEST-53, P-4); no try/catch so any failure rolls back all POs.
    for (const group of groups) {
      const created = await this.purchaseOrderService.create({
        supplierId: group.supplierId,
        note: null,
        lines: group.lines,
      });
      orders.push(created);
    }
    return orders;
  }

  private logCreatedOrders(orders: readonly IPurchaseOrderView[]): void {
    for (const order of orders) {
      this.logger.log(
        `reorder.po_created ${JSON.stringify({
          poId: order.id,
          poNo: order.poNo,
          supplierId: order.supplierId,
          lineCount: order.lines.length,
        })}`,
      );
    }
  }

  private buildListView(candidates: readonly IReorderCandidate[]): IReorderListView {
    return {
      items: candidates.map((candidate) => this.toItemView(candidate)),
    };
  }

  private toItemView(candidate: IReorderCandidate): IReorderItemView {
    return {
      inventoryItemId: candidate.inventoryItemId,
      name: candidate.name,
      category: candidate.category,
      unit: candidate.unit,
      containerName: candidate.containerName,
      containerSize: candidate.containerSize,
      purchaseUnit: candidate.purchaseUnit,
      unitsPerPurchase: candidate.unitsPerPurchase,
      quantityOnHand: candidate.quantityOnHand,
      lowStockThreshold: candidate.lowStockThreshold,
      averageCost: candidate.averageCost,
      defaultSupplierId: candidate.defaultSupplierId,
      reason: candidate.request !== null ? 'request' : 'threshold',
      request: candidate.request,
      suggestedQty: computeSuggestedQty({
        quantityOnHand: candidate.quantityOnHand,
        lowStockThreshold: candidate.lowStockThreshold,
        unitsPerPurchase: candidate.unitsPerPurchase,
        containerSize: candidate.containerSize,
      }),
    };
  }

  private async requireActiveItem(itemId: string): Promise<void> {
    const rows = await this.itemReader.findByIds([itemId]);
    const item = rows[0];
    if (!item || !item.isActive) {
      throw new DomainException('VALIDATION_ERROR', ITEM_NOT_ACTIVE_MESSAGE, 400);
    }
  }

  private async requireActiveSupplier(supplierId: string): Promise<void> {
    const supplier = await this.supplierRepository.findById(supplierId);
    if (!supplier || !supplier.isActive) {
      throw new DomainException('VALIDATION_ERROR', SUPPLIER_NOT_ACTIVE_MESSAGE, 400);
    }
  }

  private buildDefaultSupplierView(itemId: string, supplierId: string): IDefaultSupplierView {
    return {
      inventoryItemId: itemId,
      defaultSupplierId: supplierId,
    };
  }
}
