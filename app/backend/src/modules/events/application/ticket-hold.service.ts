import { Injectable, Logger } from '@nestjs/common';
import type { TicketHold } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';
import { IdempotencyService } from '../../../common/idempotency/idempotency.service.js';
import type { IdempotencyGate } from '../../../common/idempotency/idempotency.types.js';
import { requestHash } from '../../../common/idempotency/request-hash.js';
import { ITurnstileVerifier } from '../domain/ports/turnstile-verifier.port.js';
import type { ITicketHold, ITicketHoldCommand, ITicketHoldRequest } from '../domain/tickets.types.js';
import { HoldLimitException } from './hold-limit.exception.js';
import { PublicRateLimit } from './public-rate-limit.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { RateLimitedException } from './rate-limited.exception.js';
import { botCheckFailed } from './reservation-errors.js';
import { holdRateLimit } from './ticket-errors.js';
import { normalisePhone } from './ticket-hold-fields.js';
import { TicketHoldWriter } from './ticket-hold-writer.js';

const SCOPE = 'ticket-hold';

/**
 * A guest's ticket hold from the public page (BRIEF-141 P-1, P-2): the body is already parsed → an
 * Idempotency-Key replay answers first, before any counter → POST limit per IP → Turnstile (fail closed) →
 * hold limit per phone (only checked requests count) → the transaction. Redis, Turnstile and idempotency all
 * stay outside it. Logs carry the event id, qty and result — never the name or the phone (P-4, SEC-5).
 */
@Injectable()
export class TicketHoldService {
  private readonly logger = new Logger(TicketHoldService.name);

  public constructor(
    private readonly turnstileVerifier: ITurnstileVerifier,
    private readonly rateLimit: PublicRateLimit,
    private readonly writer: TicketHoldWriter,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  public async create(command: ITicketHoldCommand): Promise<TicketHold> {
    const hash = this.requestHashOf(command);
    const gate = await this.idempotencyService.begin<TicketHold>({ scope: SCOPE, key: command.idempotencyKey, hash });
    return await this.replayOrCreate(gate, command, hash);
  }

  /** The single-use Turnstile token is not hashed: a retry with a fresh token is the same request (P-1). */
  private requestHashOf(command: ITicketHoldCommand): string {
    const { buyerName, buyerPhone, qty } = command.input;
    return requestHash({ eventId: command.eventId, buyerName, buyerPhone, qty });
  }

  private async replayOrCreate(gate: IdempotencyGate<TicketHold>, command: ITicketHoldCommand, hash: string): Promise<TicketHold> {
    if (gate.kind === 'replay') return gate.body;
    return await this.createOnce(command, hash);
  }

  /** `cancel` on any refusal, so the guest may retry with the same key (as EventsController.createNew). */
  private async createOnce(command: ITicketHoldCommand, hash: string): Promise<TicketHold> {
    try {
      const hold = await this.createLogged(command);
      await this.idempotencyService.finish({ scope: SCOPE, key: command.idempotencyKey, hash, body: hold });
      return hold;
    } catch (error) {
      await this.idempotencyService.cancel(SCOPE, command.idempotencyKey);
      throw error;
    }
  }

  private async createLogged(command: ITicketHoldCommand): Promise<TicketHold> {
    const request = this.toRequest(command);
    try {
      const hold = await this.admitAndWrite(command, request);
      this.logResult(request, 'created');
      return hold;
    } catch (error) {
      this.logRefusal(request, error);
      throw error;
    }
  }

  private toRequest(command: ITicketHoldCommand): ITicketHoldRequest {
    return {
      eventId: command.eventId,
      buyerName: command.input.buyerName,
      buyerPhone: normalisePhone(command.input.buyerPhone),
      qty: command.input.qty,
    };
  }

  /** P-2 order: IP limit → bot check → hold limit per phone → the transaction. */
  private async admitAndWrite(command: ITicketHoldCommand, request: ITicketHoldRequest): Promise<TicketHold> {
    this.verifyIpAllowed(await this.rateLimit.hitPostIp(command.ip));
    await this.verifyNotBot(command.input.turnstileToken, command.ip);
    this.verifyPhoneAllowed(await this.rateLimit.hitHoldPhone(request.buyerPhone));
    return this.toTicketHold(await this.writer.insert(request));
  }

  private verifyIpAllowed(result: IRateLimitResult): void {
    if (!result.allowed) throw new RateLimitedException(result.retryAfterSeconds);
  }

  private async verifyNotBot(token: string, ip: string): Promise<void> {
    if (!(await this.turnstileVerifier.verify(token, ip))) throw botCheckFailed();
  }

  private verifyPhoneAllowed(result: IRateLimitResult): void {
    if (!result.allowed) throw holdRateLimit(result.retryAfterSeconds);
  }

  private toTicketHold(hold: ITicketHold): TicketHold {
    return {
      id: hold.id,
      eventId: hold.eventId,
      qty: hold.qty,
      unitPrice: hold.unitPrice,
      amount: hold.amount,
      qrPayload: hold.qrPayload,
      expiresAt: hold.expiresAt.toISOString(),
      status: hold.status,
    };
  }

  /** P-4 lists the results worth a line; other refusals (404, IP limit, whole bar, PromptPay) log nothing here. */
  private logRefusal(request: ITicketHoldRequest, error: unknown): void {
    const result = this.refusalResult(error);
    if (result !== null) this.logResult(request, result);
  }

  private refusalResult(error: unknown): string | null {
    if (error instanceof HoldLimitException) return `limit_${error.limit.reason}`;
    if (!(error instanceof DomainException)) return null;
    if (error.code === 'SOLD_OUT') return 'sold_out';
    if (error.code === 'BOT_CHECK_FAILED') return 'bot';
    return null;
  }

  private logResult(request: ITicketHoldRequest, result: string): void {
    this.logger.log(`ticket.hold eventId=${request.eventId} qty=${request.qty} result=${result}`);
  }
}
