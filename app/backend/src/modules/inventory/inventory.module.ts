import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Clock } from '../../common/clock.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { SystemClock } from '../../common/system-clock.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { IamModule } from '../iam/iam.module.js';
import { ContainerOpenService } from './application/container-open.service.js';
import { ContainerUndoService } from './application/container-undo.service.js';
import { LossExplanationService } from './application/loss-explanation.service.js';
import { RecipeService } from './application/recipe.service.js';
import { RestockRequestService } from './application/restock-request.service.js';
import { StaffNamesService } from './application/staff-names.service.js';
import { StockAdjustmentService } from './application/stock-adjustment.service.js';
import { StockCostQuery } from './application/stock-cost.query.js';
import { StockHistoryQuery } from './application/stock-history.query.js';
import { StockLossReport } from './application/stock-loss.query.js';
import { StockOverrideReviewService } from './application/stock-override-review.service.js';
import { StockAvailabilityService } from './application/stock-availability.service.js';
import { StockCountService } from './application/stock-count.service.js';
import { StockDeductionService } from './application/stock-deduction.service.js';
import { StockItemService } from './application/stock-item.service.js';
import { StockItemSupplierService } from './application/stock-item-supplier.service.js';
import { StockReceiveService } from './application/stock-receive.service.js';
import { IContainerOpenRepository } from './domain/ports/container-open.repository.port.js';
import { IRecipeRepository } from './domain/ports/recipe.repository.port.js';
import { IRestockRequestRepository } from './domain/ports/restock-request.repository.port.js';
import { IStockAvailabilityRepository } from './domain/ports/stock-availability.repository.port.js';
import { IStockCostRepository } from './domain/ports/stock-cost.repository.port.js';
import { IStockCountRepository } from './domain/ports/stock-count.repository.port.js';
import { IStockLedgerRepository } from './domain/ports/stock-ledger.repository.port.js';
import { IStockHistoryRepository } from './domain/ports/stock-history.repository.port.js';
import { IStockItemRepository } from './domain/ports/stock-item.repository.port.js';
import { IStockLossRepository } from './domain/ports/stock-loss.repository.port.js';
import { IStockOverrideReviewRepository } from './domain/ports/stock-override-review.repository.port.js';
import { ContainerOpensController } from './infrastructure/http/container-opens.controller.js';
import { RecipesController } from './infrastructure/http/recipes.controller.js';
import { StockAdjustmentsController } from './infrastructure/http/stock-adjustments.controller.js';
import { StockCountsController } from './infrastructure/http/stock-counts.controller.js';
import { StockItemsController } from './infrastructure/http/stock-items.controller.js';
import { StockLossController } from './infrastructure/http/stock-loss.controller.js';
import { StockOverrideReviewController } from './infrastructure/http/stock-override-review.controller.js';
import { StockTransactionsController } from './infrastructure/http/stock-transactions.controller.js';
import { ContainerOpenTypeormRepository } from './infrastructure/persistence/container-open.typeorm-repository.js';
import { inventoryEntities } from './infrastructure/persistence/inventory.entities.js';
import { RecipeTypeormRepository } from './infrastructure/persistence/recipe.typeorm-repository.js';
import { RestockRequestTypeormRepository } from './infrastructure/persistence/restock-request.typeorm-repository.js';
import { StockAvailabilityTypeormRepository } from './infrastructure/persistence/stock-availability.typeorm-repository.js';
import { StockCostTypeormReader } from './infrastructure/persistence/stock-cost.typeorm-reader.js';
import { StockCountTypeormRepository } from './infrastructure/persistence/stock-count.typeorm-repository.js';
import { StockLedgerTypeormRepository } from './infrastructure/persistence/stock-ledger.typeorm-repository.js';
import { StockHistoryTypeormRepository } from './infrastructure/persistence/stock-history.typeorm-repository.js';
import { StockItemTypeormRepository } from './infrastructure/persistence/stock-item.typeorm-repository.js';
import { StockLossTypeormRepository } from './infrastructure/persistence/stock-loss.typeorm-repository.js';
import { StockOverrideReviewTypeormRepository } from './infrastructure/persistence/stock-override-review.typeorm-repository.js';

@Module({
  // BRIEF-094 P-13: IamModule for staff display names (it imports only TypeORM, so no cycle).
  imports: [TypeOrmModule.forFeature(inventoryEntities), RedisModule, IamModule],
  controllers: [
    StockItemsController,
    RecipesController,
    ContainerOpensController,
    StockLossController,
    StockAdjustmentsController,
    StockTransactionsController,
    StockCountsController,
    StockOverrideReviewController,
  ],
  providers: [
    { provide: IStockItemRepository, useClass: StockItemTypeormRepository },
    { provide: IRecipeRepository, useClass: RecipeTypeormRepository },
    { provide: IStockLedgerRepository, useClass: StockLedgerTypeormRepository },
    { provide: IStockAvailabilityRepository, useClass: StockAvailabilityTypeormRepository },
    { provide: IContainerOpenRepository, useClass: ContainerOpenTypeormRepository },
    { provide: IStockLossRepository, useClass: StockLossTypeormRepository },
    { provide: IStockHistoryRepository, useClass: StockHistoryTypeormRepository },
    { provide: IStockCountRepository, useClass: StockCountTypeormRepository },
    { provide: IRestockRequestRepository, useClass: RestockRequestTypeormRepository },
    { provide: IStockOverrideReviewRepository, useClass: StockOverrideReviewTypeormRepository },
    { provide: IStockCostRepository, useClass: StockCostTypeormReader },
    { provide: Clock, useClass: SystemClock },
    IdempotencyService,
    StockItemService,
    StockItemSupplierService,
    RecipeService,
    StockAvailabilityService,
    StockDeductionService,
    StockReceiveService,
    ContainerOpenService,
    ContainerUndoService,
    StaffNamesService,
    StockLossReport,
    LossExplanationService,
    StockAdjustmentService,
    StockHistoryQuery,
    StockCountService,
    StockOverrideReviewService,
    RestockRequestService,
    StockCostQuery,
  ],
  exports: [
    StockDeductionService,
    StockAvailabilityService,
    StockReceiveService,
    StockItemSupplierService,
    RecipeService,
    RestockRequestService,
    StockCostQuery,
  ],
})
export class InventoryModule {}
