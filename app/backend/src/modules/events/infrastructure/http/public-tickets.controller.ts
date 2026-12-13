import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  CreateTicketHoldSchema,
  PublicETicketSchema,
  TicketHoldSchema,
  TicketPurchaseSchema,
  TicketSlipSchema,
  UuidSchema,
  type PublicETicket,
  type TicketHold,
  type TicketPurchase,
} from '@bar/contracts';
import { DomainException } from '../../../../common/domain-exception.js';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { requireUuid } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import type { SlipCheck } from '../../../payment/domain/ports/slip-verifier.port.js';
import { ETicketService } from '../../application/e-ticket.service.js';
import { HoldLimitException } from '../../application/hold-limit.exception.js';
import { RateLimitedException } from '../../application/rate-limited.exception.js';
import { TicketHoldService } from '../../application/ticket-hold.service.js';
import { TicketSlipService } from '../../application/ticket-slip.service.js';
import { clientIp } from './client-ip.js';
import { PublicRateLimitGuard } from './public-rate-limit.guard.js';

const API_ERROR = { $ref: '#/components/schemas/ApiError' };
const NOT_ON_SALE = 'ไม่พบอีเวนต์ที่เปิดขายตั๋ว';
const HOLD_NOT_FOUND = 'ไม่พบรายการซื้อตั๋ว';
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

const SLIP_RULES =
  'No session. Verifies the guest\'s transfer slip with EasySlip, then in one transaction spends it (a slip pays once ' +
  'across bills, deposits and ticket holds) and issues one ticket per seat with a 6-character door code. Order: body ' +
  '(400 VALIDATION_ERROR) → bad or unknown hold id 404 NOT_FOUND → 10 slip POSTs per IP per 10 min (429 RATE_LIMITED ' +
  '+ Retry-After) → hold rejected earlier: 409 HOLD_EXPIRED_SOLD_OUT, no EasySlip call → EasySlip: unreadable 422 ' +
  'SLIP_INVALID · not ready 409 SLIP_PENDING · down 503 SLIP_SERVICE_UNAVAILABLE → in the transaction: hold paid by ' +
  'another slip 409 INVALID_STATE_TRANSITION · other receiver 422 SLIP_WRONG_RECEIVER · receiver unclear 422 ' +
  'SLIP_RECEIVER_UNCLEAR · amount other than the hold 422 SLIP_AMOUNT_MISMATCH · hold expired and no seat left: the ' +
  'hold is rejected, the slip recorded and spent, 409 HOLD_EXPIRED_SOLD_OUT (refund by the venue) · slip already ' +
  'used 409 SLIP_ALREADY_USED. A hold expired with seats still free issues tickets. The same slip again for the hold ' +
  'it paid: 200 with the same codes and new link tokens (old links stop working). Tickets ordered by shortCode; ' +
  'eTicketToken is the first ticket\'s link token. Ticket money never creates a payment row.';
const E_TICKET_RULES =
  'No session: the e-ticket page. The token (43 base64url characters) is any ticket\'s link token and opens the whole ' +
  'purchase: event, buyer name and every ticket with its check-in time — never the phone or the amount. Malformed or ' +
  'unknown token: 404 NOT_FOUND. Cache-Control: no-store. 120 public GETs per IP per minute → 429 RATE_LIMITED with ' +
  'Retry-After (seconds).';

/** The public ticket routes (ticketing T② BRIEF-141, T③ BRIEF-142): HTTP only — limits, checks and transactions are the services'. */
@ApiTags('events')
@Controller('public')
export class PublicTicketsController {
  public constructor(
    private readonly ticketHoldService: TicketHoldService,
    private readonly ticketSlipService: TicketSlipService,
    private readonly eTicketService: ETicketService,
  ) {}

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

  @Post('holds/:id/slip')
  @HttpCode(200)
  @Public()
  @ApiOperation({ summary: 'Guest sends the transfer slip for a hold and gets the e-tickets', description: SLIP_RULES })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(TicketSlipSchema) })
  @ApiEnvelopedOk(TicketPurchaseSchema)
  @ApiNotFoundResponse({ description: 'NOT_FOUND — unknown hold', schema: API_ERROR })
  @ApiConflictResponse({
    description: 'HOLD_EXPIRED_SOLD_OUT · SLIP_ALREADY_USED · INVALID_STATE_TRANSITION · SLIP_PENDING',
    schema: API_ERROR,
  })
  @ApiResponse({ status: 422, description: 'SLIP_INVALID · SLIP_WRONG_RECEIVER · SLIP_RECEIVER_UNCLEAR · SLIP_AMOUNT_MISMATCH', schema: API_ERROR })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED', schema: API_ERROR })
  @ApiResponse({ status: 503, description: 'SLIP_SERVICE_UNAVAILABLE', schema: API_ERROR })
  public async sendSlip(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<TicketPurchase> {
    const slip = this.parseSlip(body);
    const holdId = requireUuid(id, HOLD_NOT_FOUND);
    try {
      return await this.ticketSlipService.submit({ holdId, slip, ip: clientIp(request) });
    } catch (error) {
      this.setRetryAfter(response, error);
      throw error;
    }
  }

  @Get('tickets/:token')
  @Public()
  @UseGuards(PublicRateLimitGuard)
  @ApiOperation({ summary: 'Guest opens the e-ticket page', description: E_TICKET_RULES })
  @ApiParam({ name: 'token', schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' } })
  @ApiEnvelopedOk(PublicETicketSchema)
  @ApiNotFoundResponse({ description: 'NOT_FOUND — malformed or unknown token', schema: API_ERROR })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED', schema: API_ERROR })
  public async eTicket(
    @Param('token') token: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicETicket> {
    // Set before the read so a 404 is not cached either: the token is a bearer secret in the URL.
    response.setHeader('Cache-Control', 'no-store');
    return await this.eTicketService.read(token);
  }

  /** Same rule as the bill and deposit slip routes: a QR payload or an image, exactly one. */
  private parseSlip(body: unknown): SlipCheck {
    const parsed = TicketSlipSchema.parse(body);
    if (parsed.payload !== undefined) return { payload: parsed.payload };
    if (parsed.image !== undefined) return { image: parsed.image };
    throw new DomainException('VALIDATION_ERROR', 'ต้องส่ง payload หรือรูปอย่างใดอย่างหนึ่ง', 400);
  }

  private setRetryAfter(response: Response, error: unknown): void {
    const seconds = this.retryAfterOf(error);
    if (seconds !== null) response.setHeader('Retry-After', String(seconds));
  }

  /** The IP limits and the per-phone hold rate carry the window left. */
  private retryAfterOf(error: unknown): number | null {
    if (error instanceof RateLimitedException) return error.retryAfterSeconds;
    if (error instanceof HoldLimitException) return error.retryAfterSeconds;
    return null;
  }
}
