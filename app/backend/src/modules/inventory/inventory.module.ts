import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { RecipeService } from './application/recipe.service.js';
import { StockItemService } from './application/stock-item.service.js';
import { IRecipeRepository } from './domain/ports/recipe.repository.port.js';
import { IStockItemRepository } from './domain/ports/stock-item.repository.port.js';
import { RecipesController } from './infrastructure/http/recipes.controller.js';
import { StockItemsController } from './infrastructure/http/stock-items.controller.js';
import { inventoryEntities } from './infrastructure/persistence/inventory.entities.js';
import { RecipeTypeormRepository } from './infrastructure/persistence/recipe.typeorm-repository.js';
import { StockItemTypeormRepository } from './infrastructure/persistence/stock-item.typeorm-repository.js';

@Module({
  imports: [TypeOrmModule.forFeature(inventoryEntities), RedisModule],
  controllers: [StockItemsController, RecipesController],
  providers: [
    { provide: IStockItemRepository, useClass: StockItemTypeormRepository },
    { provide: IRecipeRepository, useClass: RecipeTypeormRepository },
    IdempotencyService,
    StockItemService,
    RecipeService,
  ],
})
export class InventoryModule {}
