import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { RecipeService } from './application/recipe.service.js';
import { StockAvailabilityService } from './application/stock-availability.service.js';
import { StockDeductionService } from './application/stock-deduction.service.js';
import { StockItemService } from './application/stock-item.service.js';
import { IRecipeRepository } from './domain/ports/recipe.repository.port.js';
import { IStockAvailabilityRepository } from './domain/ports/stock-availability.repository.port.js';
import { IStockLedgerRepository } from './domain/ports/stock-ledger.repository.port.js';
import { IStockItemRepository } from './domain/ports/stock-item.repository.port.js';
import { RecipesController } from './infrastructure/http/recipes.controller.js';
import { StockItemsController } from './infrastructure/http/stock-items.controller.js';
import { inventoryEntities } from './infrastructure/persistence/inventory.entities.js';
import { RecipeTypeormRepository } from './infrastructure/persistence/recipe.typeorm-repository.js';
import { StockAvailabilityTypeormRepository } from './infrastructure/persistence/stock-availability.typeorm-repository.js';
import { StockLedgerTypeormRepository } from './infrastructure/persistence/stock-ledger.typeorm-repository.js';
import { StockItemTypeormRepository } from './infrastructure/persistence/stock-item.typeorm-repository.js';

@Module({
  imports: [TypeOrmModule.forFeature(inventoryEntities), RedisModule],
  controllers: [StockItemsController, RecipesController],
  providers: [
    { provide: IStockItemRepository, useClass: StockItemTypeormRepository },
    { provide: IRecipeRepository, useClass: RecipeTypeormRepository },
    { provide: IStockLedgerRepository, useClass: StockLedgerTypeormRepository },
    { provide: IStockAvailabilityRepository, useClass: StockAvailabilityTypeormRepository },
    IdempotencyService,
    StockItemService,
    RecipeService,
    StockAvailabilityService,
    StockDeductionService,
  ],
  exports: [StockDeductionService, StockAvailabilityService],
})
export class InventoryModule {}
