import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventCategoryService } from './application/event-category.service.js';
import { IEventCategoryRepository } from './domain/ports/event-category.repository.port.js';
import { EventCategoriesController } from './infrastructure/http/event-categories.controller.js';
import { EventCategoryTypeormRepository } from './infrastructure/persistence/event-category.typeorm-repository.js';
import { eventsEntities } from './infrastructure/persistence/events.entities.js';

@Module({
  imports: [TypeOrmModule.forFeature(eventsEntities)],
  controllers: [EventCategoriesController],
  providers: [{ provide: IEventCategoryRepository, useClass: EventCategoryTypeormRepository }, EventCategoryService],
})
export class EventsModule {}
