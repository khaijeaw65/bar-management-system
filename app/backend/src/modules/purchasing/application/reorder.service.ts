import { Injectable } from '@nestjs/common';
import { DomainException } from '../../../common/domain-exception.js';
import { StockItemSupplierService } from '../../inventory/application/stock-item-supplier.service.js';
import { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import { IReorderQuery, type IReorderCandidate } from '../domain/ports/reorder.query.port.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import { ITEM_NOT_ACTIVE_MESSAGE, SUPPLIER_NOT_ACTIVE_MESSAGE } from '../domain/purchase-order.errors.js';
import { computeSuggestedQty } from '../domain/reorder-math.js';
import type { IDefaultSupplierView, IReorderItemView, IReorderListView } from './reorder.types.js';

@Injectable()
export class ReorderService {
  public constructor(
    private readonly reorderQuery: IReorderQuery,
    private readonly supplierRepository: ISupplierRepository,
    private readonly itemReader: IPoItemReader,
    private readonly stockItemSupplierService: StockItemSupplierService,
  ) {}

  public async list(): Promise<IReorderListView> {
    const candidates = await this.reorderQuery.list();
    return this.buildListView(candidates);
  }

  public async setDefaultSupplier(itemId: string, supplierId: string): Promise<IDefaultSupplierView> {
    await this.requireActiveItem(itemId);
    await this.requireActiveSupplier(supplierId);
    await this.stockItemSupplierService.setDefaultSupplier(itemId, supplierId);
    return this.buildDefaultSupplierView(itemId, supplierId);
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
