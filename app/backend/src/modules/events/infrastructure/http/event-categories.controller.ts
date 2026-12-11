import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  CreateEventCategorySchema,
  EventCategoryListSchema,
  EventCategorySchema,
  UpdateEventCategorySchema,
  UuidSchema,
  type EventCategory,
  type EventCategoryList,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { EventCategoryService } from '../../application/event-category.service.js';

@ApiTags('events')
@Controller('event-categories')
export class EventCategoriesController {
  public constructor(private readonly categoryService: EventCategoryService) {}

  @Get()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Event categories, active and inactive',
    description: `${staffAccess('event:manage')} Ordered by sortOrder, then name (max 200).`,
  })
  @ApiEnvelopedOk(EventCategoryListSchema)
  public async list(): Promise<EventCategoryList> {
    return await this.categoryService.list();
  }

  @Post()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Add an event category',
    description:
      `${staffAccess('event:manage')} Added after the last sort order. ` +
      'A name an active category already uses (case and outer spaces ignored) → 409 EVENT_CATEGORY_NAME_TAKEN.',
  })
  @ApiBody({ schema: zodToOpenApi(CreateEventCategorySchema) })
  @ApiEnvelopedCreated(EventCategorySchema)
  public async create(@Body() body: unknown): Promise<EventCategory> {
    return await this.categoryService.create(CreateEventCategorySchema.parse(body));
  }

  @Patch(':id')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Rename, reorder, deactivate or reactivate an event category',
    description:
      `${staffAccess('event:manage')} Partial: name, sortOrder, isActive. ` +
      'A name (or a reactivation) clashing with an active category → 409 EVENT_CATEGORY_NAME_TAKEN; unknown id → 404.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(UpdateEventCategorySchema) })
  @ApiEnvelopedOk(EventCategorySchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<EventCategory> {
    const parsed = UpdateEventCategorySchema.parse(body);
    return await this.categoryService.update(requireUuid(id, 'ไม่พบหมวดอีเวนต์'), parsed);
  }
}
