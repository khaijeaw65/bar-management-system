import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { DomainException } from '../../../common/domain-exception.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';

const ITEM_NOT_ACTIVE_MESSAGE = 'สินค้าไม่พบหรือปิดใช้งานแล้ว';

@Injectable()
export class StockItemSupplierService {
  public constructor(private readonly stockItemRepository: IStockItemRepository) {}

  @Transactional()
  public async setDefaultSupplier(itemId: string, supplierId: string): Promise<void> {
    await this.requireLockedActiveItem(itemId);
    await this.stockItemRepository.saveDefaultSupplier(itemId, supplierId);
  }

  private async requireLockedActiveItem(itemId: string): Promise<void> {
    const item = await this.stockItemRepository.lockById(itemId);
    if (!item || !item.isActive) {
      throw new DomainException('VALIDATION_ERROR', ITEM_NOT_ACTIVE_MESSAGE, 400);
    }
  }
}
