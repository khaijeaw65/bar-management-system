import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { StorageModule } from '../../common/storage/storage.module.js';
import { RedisModule } from '../../providers/redis/redis.module.js';
import { EventCategoryService } from './application/event-category.service.js';
import { EventPhotoService } from './application/event-photo.service.js';
import { EventService } from './application/event.service.js';
import { IEventCategoryRepository } from './domain/ports/event-category.repository.port.js';
import { IEventRepository } from './domain/ports/event.repository.port.js';
import { EventCategoriesController } from './infrastructure/http/event-categories.controller.js';
import { EventsController } from './infrastructure/http/events.controller.js';
import { EventCategoryTypeormRepository } from './infrastructure/persistence/event-category.typeorm-repository.js';
import { EventTypeormRepository } from './infrastructure/persistence/event.typeorm-repository.js';
import { eventsEntities } from './infrastructure/persistence/events.entities.js';

@Module({
  imports: [TypeOrmModule.forFeature(eventsEntities), RedisModule, StorageModule],
  controllers: [EventCategoriesController, EventsController],
  providers: [
    { provide: IEventCategoryRepository, useClass: EventCategoryTypeormRepository },
    { provide: IEventRepository, useClass: EventTypeormRepository },
    IdempotencyService,
    EventPhotoService,
    EventCategoryService,
    EventService,
  ],
})
export class EventsModule {}
