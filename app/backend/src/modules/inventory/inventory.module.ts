import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clock } from '../../common/clock.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { SystemClock } from '../../common/system-clock.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { IamModule } from '../iam/iam.module.js';
import { ContainerOpenService } from './application/container-open.service.js';
import { ContainerUndoService } from './application/container-undo.service.js';
import { RecipeService } from './application/recipe.service.js';
import { StockAvailabilityService } from './application/stock-availability.service.js';
import { StockDeductionService } from './application/stock-deduction.service.js';
import { StockItemService } from './application/stock-item.service.js';
import { IContainerOpenRepository } from './domain/ports/container-open.repository.port.js';
import { IRecipeRepository } from './domain/ports/recipe.repository.port.js';
import { IStockAvailabilityRepository } from './domain/ports/stock-availability.repository.port.js';
import { IStockLedgerRepository } from './domain/ports/stock-ledger.repository.port.js';
import { IStockItemRepository } from './domain/ports/stock-item.repository.port.js';
import { IStockLossRepository } from './domain/ports/stock-loss.repository.port.js';
import { ContainerOpensController } from './infrastructure/http/container-opens.controller.js';
import { RecipesController } from './infrastructure/http/recipes.controller.js';
import { StockItemsController } from './infrastructure/http/stock-items.controller.js';
import { ContainerOpenTypeormRepository } from './infrastructure/persistence/container-open.typeorm-repository.js';
import { inventoryEntities } from './infrastructure/persistence/inventory.entities.js';
import { RecipeTypeormRepository } from './infrastructure/persistence/recipe.typeorm-repository.js';
import { StockAvailabilityTypeormRepository } from './infrastructure/persistence/stock-availability.typeorm-repository.js';
import { StockLedgerTypeormRepository } from './infrastructure/persistence/stock-ledger.typeorm-repository.js';
import { StockItemTypeormRepository } from './infrastructure/persistence/stock-item.typeorm-repository.js';
import { StockLossTypeormRepository } from './infrastructure/persistence/stock-loss.typeorm-repository.js';

@Module({
  // BRIEF-094 P-13: IamModule for staff display names (it imports only TypeORM, so no cycle).
  imports: [TypeOrmModule.forFeature(inventoryEntities), RedisModule, IamModule],
  controllers: [StockItemsController, RecipesController, ContainerOpensController],
  providers: [
    { provide: IStockItemRepository, useClass: StockItemTypeormRepository },
    { provide: IRecipeRepository, useClass: RecipeTypeormRepository },
    { provide: IStockLedgerRepository, useClass: StockLedgerTypeormRepository },
    { provide: IStockAvailabilityRepository, useClass: StockAvailabilityTypeormRepository },
    { provide: IContainerOpenRepository, useClass: ContainerOpenTypeormRepository },
    { provide: IStockLossRepository, useClass: StockLossTypeormRepository },
    { provide: Clock, useClass: SystemClock },
    IdempotencyService,
    StockItemService,
    RecipeService,
    StockAvailabilityService,
    StockDeductionService,
    ContainerOpenService,
    ContainerUndoService,
  ],
  exports: [StockDeductionService, StockAvailabilityService],
})
export class InventoryModule {}
