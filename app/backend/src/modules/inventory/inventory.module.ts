import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { StockItemService } from './application/stock-item.service.js';
import { IStockItemRepository } from './domain/ports/stock-item.repository.port.js';
import { StockItemsController } from './infrastructure/http/stock-items.controller.js';
import { inventoryEntities } from './infrastructure/persistence/inventory.entities.js';
import { StockItemTypeormRepository } from './infrastructure/persistence/stock-item.typeorm-repository.js';

@Module({
  imports: [TypeOrmModule.forFeature(inventoryEntities), RedisModule],
  controllers: [StockItemsController],
  providers: [
    { provide: IStockItemRepository, useClass: StockItemTypeormRepository },
    IdempotencyService,
    StockItemService,
  ],
})
export class InventoryModule {}
