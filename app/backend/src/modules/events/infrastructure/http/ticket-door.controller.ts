import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBody, ApiConflictResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  TicketCheckInResultSchema,
  TicketCheckInSchema,
  TicketDoorSummaryQuerySchema,
  TicketDoorSummarySchema,
  TicketReportSchema,
  TicketSearchListSchema,
  TicketSearchQuerySchema,
  UuidSchema,
  type TicketCheckInResult,
  type TicketDoorSummary,
  type TicketReport,
  type TicketSearchList,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { TicketDoorService } from '../../application/ticket-door.service.js';
import { TicketReportService } from '../../application/ticket-report.service.js';

const API_ERROR = { $ref: '#/components/schemas/ApiError' };
const EVENT_NOT_FOUND = 'ไม่พบอีเวนต์';
const CHECK_IN_RULES =
  'Checks a ticket in by its 6-character code (case-insensitive; letters without I / O, digits 2–9 — else 400 ' +
  'VALIDATION_ERROR). Each ticket gets in once: one conditional update, so of two devices scanning together one gets ' +
  '200 and the other 409 TICKET_USED (I-1). 200: position in the purchase (by code), holdQty and the purchase\'s other ' +
  'unused codes. Already checked in → 409 TICKET_USED, data { checkedInAt, checkedInByName } (also on a retry after a ' +
  'lost answer, with the caller\'s own name). Code only in another event → 409 TICKET_WRONG_EVENT, data { eventTitle, ' +
  'startsAt } of the other event that starts last (DR-068); in no event → 404 ' +
  'TICKET_NOT_FOUND. Event status and time are not checked.';
const SEARCH_RULES =
  'Tickets of the event whose buyer name contains q (case-insensitive; % _ \\ match themselves), or — when q has 4 or ' +
  'more digits — whose phone ends in those digits. Ordered by buyer name then code, at most 50 rows. Phone: last 4 ' +
  'digits only, null once purged. q 2–50 characters (else 400). An unknown event or one that ended 12 h ago or more → ' +
  '404 NOT_FOUND.';
const DOOR_SUMMARY_RULES =
  'The door counter: sold = tickets of the event, checkedIn = those checked in (DR-068). A non-ticketed event ' +
  'answers 0 / 0. A malformed eventId → 400; an unknown event or one that ended 12 h ago or more → 404 NOT_FOUND.';
const REPORT_RULES =
  'Sold vs checked in, ticket income (paid holds) and paid seats per price, buyers (paid holds, paidAt desc; phone last ' +
  '4 digits only, null once purged; earlyBird = consent before earlyBirdUntil, checkedIn = their tickets in) and the ' +
  'hold / slip summary (paidLate = slip after expiry, expiredUnpaid = held past expiry, rejectedLate = late slip on a ' +
  'full event). Ticketed events of any status; an open, private, unknown or malformed id → 404 NOT_FOUND.';

/** The door and the owner's ticket report (ticketing T④, BRIEF-143 P-1). Not `TicketsController`: that is the kitchen's. */
@ApiTags('events')
@Controller()
export class TicketDoorController {
  public constructor(
    private readonly ticketDoorService: TicketDoorService,
    private readonly ticketReportService: TicketReportService,
  ) {}

  @Post('tickets/check-in')
  @HttpCode(200)
  @RequirePermissions('ticket:check_in')
  @ApiOperation({ summary: 'Check a ticket in at the door', description: `${staffAccess('ticket:check_in')} ${CHECK_IN_RULES}` })
  @ApiBody({ schema: zodToOpenApi(TicketCheckInSchema) })
  @ApiEnvelopedOk(TicketCheckInResultSchema)
  @ApiNotFoundResponse({ description: 'TICKET_NOT_FOUND', schema: API_ERROR })
  @ApiConflictResponse({
    description: 'TICKET_USED (data: TicketUsedData) · TICKET_WRONG_EVENT (data: TicketWrongEventData)',
    schema: API_ERROR,
  })
  public async checkIn(@Body() body: unknown, @CurrentUser() user: CurrentUserPayload): Promise<TicketCheckInResult> {
    const parsed = TicketCheckInSchema.parse(body);
    return await this.ticketDoorService.checkIn({ eventId: parsed.eventId, code: parsed.code, staffId: user.sub });
  }

  @Get('tickets/search')
  @RequirePermissions('ticket:check_in')
  @ApiOperation({ summary: 'Find tickets by buyer name or phone', description: `${staffAccess('ticket:check_in')} ${SEARCH_RULES}` })
  @ApiQuery({ name: 'eventId', required: true, schema: zodToOpenApi(UuidSchema) })
  @ApiQuery({ name: 'q', required: true, schema: zodToOpenApi(TicketSearchQuerySchema.shape.q) })
  @ApiEnvelopedOk(TicketSearchListSchema)
  @ApiNotFoundResponse({ description: 'NOT_FOUND — unknown event, or ended 12 h ago or more', schema: API_ERROR })
  public async search(@Query() query: unknown): Promise<TicketSearchList> {
    return await this.ticketDoorService.search(TicketSearchQuerySchema.parse(query));
  }

  @Get('tickets/door-summary')
  @RequirePermissions('ticket:check_in')
  @ApiOperation({ summary: 'Door counter of an event', description: `${staffAccess('ticket:check_in')} ${DOOR_SUMMARY_RULES}` })
  @ApiQuery({ name: 'eventId', required: true, schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(TicketDoorSummarySchema)
  @ApiNotFoundResponse({ description: 'NOT_FOUND — unknown event, or ended 12 h ago or more', schema: API_ERROR })
  public async doorSummary(@Query() query: unknown): Promise<TicketDoorSummary> {
    return await this.ticketDoorService.summary(TicketDoorSummaryQuerySchema.parse(query));
  }

  @Get('events/:id/tickets/report')
  @RequirePermissions('event:manage')
  @ApiOperation({ summary: 'Ticket report of an event', description: `${staffAccess('event:manage')} ${REPORT_RULES}` })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(TicketReportSchema)
  @ApiNotFoundResponse({ description: 'NOT_FOUND — unknown or not a ticketed event', schema: API_ERROR })
  public async report(@Param('id') id: string): Promise<TicketReport> {
    return await this.ticketReportService.report(requireUuid(id, EVENT_NOT_FOUND));
  }
}
