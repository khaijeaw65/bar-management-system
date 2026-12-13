import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  EventListQuerySchema,
  EventListSchema,
  EventReportSchema,
  EventSchema,
  EventStatusSchema,
  EventWriteSchema,
  UuidSchema,
  type Event,
  type EventList,
  type EventReport,
  type EventWrite,
} from '@bar/contracts';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { EventReportService } from '../../application/event-report.service.js';
import { EventService } from '../../application/event.service.js';

const SCOPE = 'event';
const NOT_FOUND = 'ไม่พบอีเวนต์';
const POSTER_RULE =
  '`posterKey`: a `tmp/…` key from POST /venue-profile/image-upload-url attaches a poster, null removes it, ' +
  'the event\'s current key keeps it, anything else → 400.';
const PS4_RULE = 'A ticketed event overlapping a confirmed whole-bar booking → 409 RESERVATION_CONFLICT (PS4).';
const SALE_RULE =
  'Sale keys (ticketing T①): early bird price and date both set or both null; early bird price below ticketPrice; ' +
  'earlyBirdUntil before startsAt; maxPerOrder ≤ maxPerPhone; an open event takes no price, early bird or capacity ' +
  '(absent → saved as null) — each → 400 VALIDATION_ERROR.';

@ApiTags('events')
@Controller('events')
export class EventsController {
  public constructor(
    private readonly eventService: EventService,
    private readonly idempotencyService: IdempotencyService,
    private readonly eventReportService: EventReportService,
  ) {}

  @Get()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Events, newest start first',
    description: `${staffAccess('event:manage')} Optional status filter; ordered by startsAt desc, max 200.`,
  })
  @ApiQuery({ name: 'status', required: false, schema: zodToOpenApi(EventStatusSchema) })
  @ApiEnvelopedOk(EventListSchema)
  public async list(@Query() query: unknown): Promise<EventList> {
    return await this.eventService.list(EventListQuerySchema.parse(query));
  }

  @Post()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Create a draft event (ticketed or open)',
    description:
      `${staffAccess('event:manage')} Optional Idempotency-Key (DR-017): a replay returns the same event. ` +
      `Category must be active. ${POSTER_RULE} ${PS4_RULE} ${SALE_RULE} Absent sale keys = none (caps 6 / 10).`,
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(EventWriteSchema) })
  @ApiEnvelopedCreated(EventSchema)
  public async create(@Body() body: unknown, @Headers('idempotency-key') header: string | undefined): Promise<Event> {
    const parsed = EventWriteSchema.parse(body);
    const key = idempotencyKey(header);
    const hash = requestHash(parsed);
    const gate = await this.idempotencyService.begin<Event>({ scope: SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.createNew(parsed, key, hash);
  }

  @Patch(':id')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Edit an event (whole form)',
    description:
      `${staffAccess('event:manage')} A published event stays published; changing its kind → 409 INVALID_STATE_TRANSITION. ` +
      `Private or cancelled events → 409 INVALID_STATE_TRANSITION. The unchanged category is kept even if deactivated. ${POSTER_RULE} ${PS4_RULE} ` +
      `${SALE_RULE} An absent sale key keeps the stored value. capacity below tickets sold + unexpired held seats → ` +
      `400 VALIDATION_ERROR with data { field: 'capacity', minimum, sold, held }.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(EventWriteSchema) })
  @ApiEnvelopedOk(EventSchema)
  public async update(@Param('id') id: string, @Body() body: unknown): Promise<Event> {
    const parsed = EventWriteSchema.parse(body);
    return await this.eventService.update(requireUuid(id, NOT_FOUND), parsed);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Publish a draft event',
    description:
      `${staffAccess('event:manage')} Repeat-safe: publishing a published event returns it unchanged. ` +
      `Private or cancelled events → 409 INVALID_STATE_TRANSITION. ${PS4_RULE}`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(EventSchema)
  public async publish(@Param('id') id: string): Promise<Event> {
    return await this.eventService.publish(requireUuid(id, NOT_FOUND));
  }

  @Get(':id/report')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Event night report: takings against the last 4 normal same weekdays, minus the performer fee',
    description:
      `${staffAccess('event:manage')} Any kind. Draft / cancelled / published but not started → ` +
      "409 EVENT_REPORT_UNAVAILABLE with data.reason. A running event reports with final false.",
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(EventReportSchema)
  @ApiResponse({ status: 409, description: 'EVENT_REPORT_UNAVAILABLE', schema: { $ref: '#/components/schemas/ApiError' } })
  public async report(@Param('id') id: string): Promise<EventReport> {
    return await this.eventReportService.report(requireUuid(id, NOT_FOUND));
  }

  private async createNew(parsed: EventWrite, key: string | null, hash: string): Promise<Event> {
    try {
      const event = await this.eventService.create(parsed);
      await this.idempotencyService.finish({ scope: SCOPE, key, hash, body: event });
      return event;
    } catch (error) {
      await this.idempotencyService.cancel(SCOPE, key);
      throw error;
    }
  }
}
