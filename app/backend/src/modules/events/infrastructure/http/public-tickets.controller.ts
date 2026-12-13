import { Body, Controller, Headers, Param, Post, Req, Res } from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CreateTicketHoldSchema, TicketHoldSchema, UuidSchema, type TicketHold } from '@bar/contracts';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { requireUuid } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { ApiEnvelopedCreated } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { HoldLimitException } from '../../application/hold-limit.exception.js';
import { RateLimitedException } from '../../application/rate-limited.exception.js';
import { TicketHoldService } from '../../application/ticket-hold.service.js';
import { clientIp } from './client-ip.js';

const API_ERROR = { $ref: '#/components/schemas/ApiError' };
const NOT_ON_SALE = 'ไม่พบอีเวนต์ที่เปิดขายตั๋ว';
const RULES =
  'No session. Holds qty seats for 15 minutes with an amount-locked PromptPay QR; consent must be true. Order: body ' +
  '(400 VALIDATION_ERROR) → Idempotency-Key replay (optional uuid; same key + other name / phone / qty → 409 ' +
  'IDEMPOTENCY_KEY_REUSED) → 5 public POSTs per IP per 10 min (429 RATE_LIMITED + Retry-After) → Cloudflare Turnstile ' +
  '(fail closed: 403 BOT_CHECK_FAILED) → 5 holds per phone per hour (409 HOLD_LIMIT reason rate + Retry-After) → ' +
  'event not published / not ticketed / no price or capacity / ended: 404 NOT_FOUND · a confirmed whole bar over the ' +
  'event: 409 RESERVATION_CONFLICT · qty over maxPerOrder: 409 HOLD_LIMIT per_order · paid + unexpired held seats of ' +
  'the phone over maxPerPhone: 409 HOLD_LIMIT per_phone (data.remaining) · tickets issued + unexpired holds + qty over ' +
  'capacity: 409 SOLD_OUT data.available · no PromptPay set: 409 PROMPTPAY_NOT_SET. Early-bird price while ' +
  'earlyBirdUntil is ahead. Phones: digits only, +66 → 0.';

/** The public ticket hold (ticketing T②, BRIEF-141 P-1): HTTP only — the limits, bot check and transaction are the service's. */
@ApiTags('events')
@Controller('public')
export class PublicTicketsController {
  public constructor(private readonly ticketHoldService: TicketHoldService) {}

  @Post('events/:id/holds')
  @Public()
  @ApiOperation({ summary: 'Guest holds tickets for 15 minutes', description: RULES })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(CreateTicketHoldSchema) })
  @ApiEnvelopedCreated(TicketHoldSchema)
  @ApiForbiddenResponse({ description: 'BOT_CHECK_FAILED', schema: API_ERROR })
  @ApiNotFoundResponse({ description: 'NOT_FOUND — event not on sale', schema: API_ERROR })
  @ApiConflictResponse({
    description: 'HOLD_LIMIT · SOLD_OUT · RESERVATION_CONFLICT · PROMPTPAY_NOT_SET · IDEMPOTENCY_KEY_REUSED',
    schema: API_ERROR,
  })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED', schema: API_ERROR })
  public async create(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('idempotency-key') header: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TicketHold> {
    const input = CreateTicketHoldSchema.parse(body);
    const eventId = requireUuid(id, NOT_ON_SALE);
    try {
      return await this.ticketHoldService.create({ eventId, input, ip: clientIp(request), idempotencyKey: idempotencyKey(header) });
    } catch (error) {
      this.setRetryAfter(response, error);
      throw error;
    }
  }

  private setRetryAfter(response: Response, error: unknown): void {
    const seconds = this.retryAfterOf(error);
    if (seconds !== null) response.setHeader('Retry-After', String(seconds));
  }

  /** P-6: the IP limit and the per-phone hold rate both carry the window left. */
  private retryAfterOf(error: unknown): number | null {
    if (error instanceof RateLimitedException) return error.retryAfterSeconds;
    if (error instanceof HoldLimitException) return error.retryAfterSeconds;
    return null;
  }
}
