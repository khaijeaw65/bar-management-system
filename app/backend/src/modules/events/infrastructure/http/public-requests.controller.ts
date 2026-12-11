import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiForbiddenResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  ReservationRequestReceiptSchema,
  ReservationRequestWriteSchema,
  type ReservationRequestReceipt,
} from '@bar/contracts';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { ApiEnvelopedCreated } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { RateLimitedException } from '../../application/rate-limited.exception.js';
import { ReservationRequestService } from '../../application/reservation-request.service.js';
import { clientIp } from './client-ip.js';

const API_ERROR = { $ref: '#/components/schemas/ApiError' };
const RULES =
  'No session. Status requested, source guest, no seats; consent must be true. Order: body (400 VALIDATION_ERROR, ' +
  'startsAt must be in the future) → 5 per IP per 10 min → Cloudflare Turnstile (fail closed: 403 BOT_CHECK_FAILED) → ' +
  '3 per phone per 24 h → past booking_horizon_months: 409 RESERVATION_NOT_OPEN data.reason beyond_horizon · ' +
  'a confirmed whole bar in the window: 409 RESERVATION_CONFLICT data null. A limit hit: 429 RATE_LIMITED + Retry-After (seconds).';

/** The one public write (E③, BRIEF-101): HTTP only — the limits, bot check and transaction are the service's. */
@ApiTags('events')
@Controller('public')
export class PublicRequestsController {
  public constructor(private readonly requestService: ReservationRequestService) {}

  @Post('reservation-requests')
  @Public()
  @ApiOperation({ summary: 'Guest request for a table or the whole bar', description: RULES })
  @ApiBody({ schema: zodToOpenApi(ReservationRequestWriteSchema) })
  @ApiEnvelopedCreated(ReservationRequestReceiptSchema)
  @ApiForbiddenResponse({ description: 'BOT_CHECK_FAILED', schema: API_ERROR })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED', schema: API_ERROR })
  public async create(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReservationRequestReceipt> {
    const input = ReservationRequestWriteSchema.parse(body);
    try {
      return await this.requestService.submit(input, clientIp(request));
    } catch (error) {
      if (error instanceof RateLimitedException) response.setHeader('Retry-After', String(error.retryAfterSeconds));
      throw error;
    }
  }
}
