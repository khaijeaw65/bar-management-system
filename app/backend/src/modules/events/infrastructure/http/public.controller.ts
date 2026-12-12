import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  PublicEventListSchema,
  PublicVenueSchema,
  WholeBarAvailabilityQuerySchema,
  WholeBarAvailabilitySchema,
  type PublicEventList,
  type PublicVenue,
  type WholeBarAvailability,
} from '@bar/contracts';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { PublicEventsService } from '../../application/public-events.service.js';
import { PublicRateLimitGuard } from './public-rate-limit.guard.js';

// Set only after the service returns: Nest's @Header would also tag error replies (P-4).
const CACHE_CONTROL = 'public, max-age=60';
const NO_AUTH =
  'No session: public page read. Cache-Control: public, max-age=60 on success only. ' +
  '120 requests per IP per minute → 429 RATE_LIMITED with Retry-After (seconds).';

@ApiTags('events')
@Controller('public')
@UseGuards(PublicRateLimitGuard)
@ApiTooManyRequestsResponse({ description: 'RATE_LIMITED', schema: { $ref: '#/components/schemas/ApiError' } })
export class PublicController {
  public constructor(private readonly publicEvents: PublicEventsService) {}

  @Get('venue')
  @Public()
  @ApiOperation({ summary: 'The venue profile for the public page', description: `${NO_AUTH} Photo URLs presigned for 1 hour.` })
  @ApiEnvelopedOk(PublicVenueSchema)
  public async venue(@Res({ passthrough: true }) response: Response): Promise<PublicVenue> {
    const venue = await this.publicEvents.venue();
    response.setHeader('Cache-Control', CACHE_CONTROL);
    return venue;
  }

  @Get('events')
  @Public()
  @ApiOperation({
    summary: 'Upcoming published events',
    description: `${NO_AUTH} Ticketed and open events that have not ended, soonest first, at most 50.`,
  })
  @ApiEnvelopedOk(PublicEventListSchema)
  public async events(@Res({ passthrough: true }) response: Response): Promise<PublicEventList> {
    const events = await this.publicEvents.events();
    response.setHeader('Cache-Control', CACHE_CONTROL);
    return events;
  }

  @Get('whole-bar-availability')
  @Public()
  @ApiOperation({
    summary: 'Business dates closed by a confirmed whole-bar booking in one month',
    description:
      `${NO_AUTH} month = YYYY-MM from the current business month up to booking_horizon_months ahead. ` +
      'A past month or a bad format → 400; past the horizon → 409 RESERVATION_NOT_OPEN with data.reason beyond_horizon.',
  })
  @ApiQuery({ name: 'month', required: true, schema: zodToOpenApi(WholeBarAvailabilityQuerySchema.shape.month) })
  @ApiEnvelopedOk(WholeBarAvailabilitySchema)
  public async wholeBarAvailability(
    @Query() query: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WholeBarAvailability> {
    const availability = await this.publicEvents.wholeBarAvailability(WholeBarAvailabilityQuerySchema.parse(query));
    response.setHeader('Cache-Control', CACHE_CONTROL);
    return availability;
  }
}
