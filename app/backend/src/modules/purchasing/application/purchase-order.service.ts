import { Injectable, Logger } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { CreatePurchaseOrder, PurchaseOrderListQuery, UpdatePurchaseOrder } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import { IPurchaseOrderQuery } from '../domain/ports/purchase-order.query.port.js';
import { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import {
  InvalidPoCursorError,
  ITEM_NOT_ACTIVE_MESSAGE,
  SUPPLIER_NOT_ACTIVE_MESSAGE,
} from '../domain/purchase-order.errors.js';
import type {
  IPoItemInfo,
  IPoMessageContext,
  IPurchaseOrderLineInput,
  IPurchaseOrderLineRecord,
  IPurchaseOrderPage,
  IPurchaseOrderRecord,
  IPurchaseOrderSaveFields,
  IPurchaseOrderStatusCounts,
  IPurchaseOrderWithLines,
  ISupplier,
} from '../domain/purchasing.types.js';
import { multiplyMoneyHalfUp, sumMoney } from './decimal-text.js';
import { PoMessageContextService } from './po-message-context.service.js';
import { buildPoMessage } from './po-message.js';
import type {
  IAssemblePoInput,
  IPurchaseOrderLineView,
  IPurchaseOrderListView,
  IPurchaseOrderView,
  ISendPurchaseOrderView,
  ISentPoOutcome,
} from './purchase-order.types.js';

@Injectable()
export class PurchaseOrderService {
  private readonly logger = new Logger(PurchaseOrderService.name);

  public constructor(
    private readonly poRepository: IPurchaseOrderRepository,
    private readonly poQuery: IPurchaseOrderQuery,
    private readonly itemReader: IPoItemReader,
    private readonly supplierRepository: ISupplierRepository,
    private readonly messageContext: PoMessageContextService,
  ) {}

  public async list(query: PurchaseOrderListQuery): Promise<IPurchaseOrderListView> {
    const page = await this.loadPage(query);
    const counts = await this.poQuery.countByStatus();
    const items = await this.assemblePage(page.rows);
    return this.buildListView(page, items, counts);
  }

  @Transactional()
  public async create(input: CreatePurchaseOrder): Promise<IPurchaseOrderView> {
    const supplier = await this.requireActiveSupplier(input.supplierId);
    const itemsById = await this.requireActiveItems(input.lines);
    const poNo = await this.poRepository.nextPoNumber();
    const saved = await this.poRepository.insert(poNo, this.toSaveFields(input));
    return this.buildSavedView(saved, supplier, itemsById);
  }

  @Transactional()
  public async update(id: string, input: UpdatePurchaseOrder): Promise<IPurchaseOrderView> {
    const existing = await this.getLockedOrder(id);
    this.verifyOpenForEdit(existing);
    const supplier = await this.requireActiveSupplier(input.supplierId);
    const itemsById = await this.requireActiveItems(input.lines);
    const saved = await this.poRepository.replaceAndSave(id, this.toSaveFields(input));
    return this.buildSavedView(saved, supplier, itemsById);
  }

  public async send(id: string): Promise<ISendPurchaseOrderView> {
    // Load venue + caller outside the database transaction (P-8 / NEST-55).
    const context = await this.messageContext.load();
    const sent = await this.markSentInTx(id);
    this.logSentIfTransitioned(sent);
    return this.buildSendView(sent, context);
  }

  @Transactional()
  public async unsend(id: string): Promise<IPurchaseOrderView> {
    const existing = await this.getLockedOrder(id);
    this.verifyOpenForEdit(existing);
    return await this.applyUnsend(existing);
  }

  @Transactional()
  public async cancel(id: string): Promise<IPurchaseOrderView> {
    const existing = await this.getLockedOrder(id);
    this.verifyOpenForEdit(existing);
    const saved = await this.poRepository.saveStatus(id, 'cancelled', existing.sentAt);
    return await this.loadAndAssemble(saved);
  }

  private async loadPage(query: PurchaseOrderListQuery): Promise<IPurchaseOrderPage> {
    try {
      return await this.poQuery.listPage(query);
    } catch (error) {
      if (error instanceof InvalidPoCursorError) {
        throw new DomainException('VALIDATION_ERROR', 'ไม่พบตำแหน่งหน้าที่ระบุ', 400);
      }
      throw error;
    }
  }

  private buildListView(
    page: IPurchaseOrderPage,
    items: IPurchaseOrderView[],
    counts: IPurchaseOrderStatusCounts,
  ): IPurchaseOrderListView {
    return { items, nextCursor: this.nextCursorOf(page), counts };
  }

  private nextCursorOf(page: IPurchaseOrderPage): string | null {
    if (!page.hasMore) return null;
    const last = page.rows.at(-1);
    if (!last) throw new Error('page.hasMore without a last row');
    return last.id;
  }

  private buildSavedView(
    saved: IPurchaseOrderWithLines,
    supplier: ISupplier,
    itemsById: ReadonlyMap<string, IPoItemInfo>,
  ): IPurchaseOrderView {
    return this.assembleOrder({ order: saved.order, lines: saved.lines, supplier, itemsById });
  }

  @Transactional()
  private async markSentInTx(id: string): Promise<ISentPoOutcome> {
    const existing = await this.getLockedOrder(id);
    this.verifyOpenForEdit(existing);
    const transitioned = existing.status === 'draft';
    const saved = transitioned ? await this.poRepository.saveStatus(id, 'sent', new Date()) : existing;
    const supplier = await this.requireSupplierRecord(saved.supplierId);
    const order = await this.loadAndAssemble(saved, supplier);
    return { order, supplier, transitioned };
  }

  private logSentIfTransitioned(sent: ISentPoOutcome): void {
    if (!sent.transitioned) return;
    this.logger.log(`po.sent ${JSON.stringify({ poId: sent.order.id, supplierId: sent.order.supplierId })}`);
  }

  private buildSendView(sent: ISentPoOutcome, context: IPoMessageContext): ISendPurchaseOrderView {
    return { order: sent.order, message: this.formatSentMessage(sent, context) };
  }

  private formatSentMessage(sent: ISentPoOutcome, context: IPoMessageContext): string {
    if (!sent.order.sentAt) throw new Error('sent PO is missing sentAt');
    return buildPoMessage({
      contactName: sent.supplier.contactName,
      venueName: context.venueName,
      poNo: sent.order.poNo,
      sentAt: sent.order.sentAt,
      lines: sent.order.lines,
      note: sent.order.note,
      senderDisplayName: context.senderDisplayName,
    });
  }

  private async applyUnsend(existing: IPurchaseOrderRecord): Promise<IPurchaseOrderView> {
    const target = existing.status === 'draft' ? existing : await this.poRepository.saveStatus(existing.id, 'draft', null);
    return await this.loadAndAssemble(target);
  }

  private async getLockedOrder(id: string): Promise<IPurchaseOrderRecord> {
    const existing = await this.poRepository.lockById(id);
    if (!existing) throw new DomainException('NOT_FOUND', 'ไม่พบใบสั่งซื้อ', 404);
    return existing;
  }

  private verifyOpenForEdit(order: IPurchaseOrderRecord): void {
    if (order.status !== 'draft' && order.status !== 'sent') {
      throw new DomainException('PO_NOT_OPEN', 'ใบสั่งซื้อนี้ปิดแล้ว', 409);
    }
  }

  private async requireActiveSupplier(supplierId: string): Promise<ISupplier> {
    const supplier = await this.supplierRepository.findById(supplierId);
    if (!supplier || !supplier.isActive) {
      throw new DomainException('VALIDATION_ERROR', SUPPLIER_NOT_ACTIVE_MESSAGE, 400);
    }
    return supplier;
  }

  private async requireSupplierRecord(supplierId: string): Promise<ISupplier> {
    const supplier = await this.supplierRepository.findById(supplierId);
    if (!supplier) throw new Error(`Supplier ${supplierId} missing for PO`);
    return supplier;
  }

  private async requireActiveItems(
    lines: readonly IPurchaseOrderLineInput[],
  ): Promise<ReadonlyMap<string, IPoItemInfo>> {
    const ids = [...new Set(lines.map((line) => line.inventoryItemId))];
    const rows = await this.itemReader.findByIds(ids);
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const id of ids) {
      const item = byId.get(id);
      if (!item || !item.isActive) {
        throw new DomainException('VALIDATION_ERROR', ITEM_NOT_ACTIVE_MESSAGE, 400);
      }
    }
    return byId;
  }

  private toSaveFields(input: CreatePurchaseOrder): IPurchaseOrderSaveFields {
    return {
      supplierId: input.supplierId,
      note: input.note,
      lines: input.lines.map((line) => ({
        inventoryItemId: line.inventoryItemId,
        qtyPurchaseUnits: line.qtyPurchaseUnits,
        expectedUnitCost: line.expectedUnitCost,
      })),
    };
  }

  private async loadAndAssemble(order: IPurchaseOrderRecord, loadedSupplier?: ISupplier): Promise<IPurchaseOrderView> {
    const [lines, supplier] = await Promise.all([
      this.poQuery.findLinesByPoIds([order.id]),
      loadedSupplier ? Promise.resolve(loadedSupplier) : this.requireSupplierRecord(order.supplierId),
    ]);
    const itemIds = [...new Set(lines.map((line) => line.inventoryItemId))];
    const items = await this.itemReader.findByIds(itemIds);
    const itemsById = new Map(items.map((item) => [item.id, item]));
    return this.assembleOrder({ order, lines, supplier, itemsById });
  }

  private async assemblePage(orders: readonly IPurchaseOrderRecord[]): Promise<IPurchaseOrderView[]> {
    if (orders.length === 0) return [];
    const poIds = orders.map((order) => order.id);
    const supplierIds = [...new Set(orders.map((order) => order.supplierId))];
    const [lines, suppliers] = await Promise.all([
      this.poQuery.findLinesByPoIds(poIds),
      this.supplierRepository.findByIds(supplierIds),
    ]);
    const itemIds = [...new Set(lines.map((line) => line.inventoryItemId))];
    const items = await this.itemReader.findByIds(itemIds);
    const suppliersById = new Map(suppliers.map((s) => [s.id, s]));
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const linesByPo = this.groupLinesByPo(lines);
    return orders.map((order) =>
      this.assembleOrder({
        order,
        lines: linesByPo.get(order.id) ?? [],
        supplier: this.requireMappedSupplier(suppliersById, order.supplierId),
        itemsById,
      }),
    );
  }

  private groupLinesByPo(lines: readonly IPurchaseOrderLineRecord[]): Map<string, IPurchaseOrderLineRecord[]> {
    const grouped = new Map<string, IPurchaseOrderLineRecord[]>();
    for (const line of lines) {
      const list = grouped.get(line.poId) ?? [];
      list.push(line);
      grouped.set(line.poId, list);
    }
    return grouped;
  }

  private requireMappedSupplier(suppliersById: ReadonlyMap<string, ISupplier>, supplierId: string): ISupplier {
    const supplier = suppliersById.get(supplierId);
    if (!supplier) throw new Error(`Supplier ${supplierId} missing for PO`);
    return supplier;
  }

  private assembleOrder(input: IAssemblePoInput): IPurchaseOrderView {
    const lines = input.lines.map((line) => this.assembleLine(line, input.itemsById));
    const costTotals = lines.flatMap((line) => (line.lineTotal !== null ? [line.lineTotal] : []));
    return {
      id: input.order.id,
      poNo: input.order.poNo,
      supplierId: input.order.supplierId,
      supplierName: input.supplier.name,
      status: input.order.status,
      sentAt: input.order.sentAt,
      note: input.order.note,
      lines,
      expectedTotal: sumMoney(costTotals),
      createdAt: input.order.createdAt,
      updatedAt: input.order.updatedAt,
    };
  }

  private assembleLine(
    line: IPurchaseOrderLineRecord,
    itemsById: ReadonlyMap<string, IPoItemInfo>,
  ): IPurchaseOrderLineView {
    const item = itemsById.get(line.inventoryItemId);
    if (!item) throw new Error(`Inventory item ${line.inventoryItemId} missing for PO line`);
    return {
      id: line.id,
      inventoryItemId: line.inventoryItemId,
      itemName: item.name,
      unit: item.unit,
      containerName: item.containerName,
      containerSize: item.containerSize,
      purchaseUnit: item.purchaseUnit,
      unitsPerPurchase: item.unitsPerPurchase,
      qtyPurchaseUnits: line.qtyPurchaseUnits,
      expectedUnitCost: line.expectedUnitCost,
      lineTotal:
        line.expectedUnitCost !== null ? multiplyMoneyHalfUp(line.qtyPurchaseUnits, line.expectedUnitCost) : null,
    };
  }
}
