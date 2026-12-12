import { Injectable, Logger } from '@nestjs/common';
import type { ReservationRequestReceipt, ReservationRequestWrite } from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { ITurnstileVerifier } from '../domain/ports/turnstile-verifier.port.js';
import { PublicRateLimit } from './public-rate-limit.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { RateLimitedException } from './rate-limited.exception.js';
import { botCheckFailed, requestInPast } from './reservation-errors.js';
import { ReservationRequestWriter } from './reservation-request-writer.js';

/**
 * Guest booking request from the public page (BRIEF-101 P-3 order): body already parsed → time in the
 * future → POST limit per IP → Turnstile (fail closed) → limit per phone (only checked requests count, so a
 * caller without a token cannot burn a guest's quota) → the transaction. A request refused later still
 * counts. Logs carry id + scope, never the name or the phone.
 */
@Injectable()
export class ReservationRequestService {
  private readonly logger = new Logger(ReservationRequestService.name);

  public constructor(
    private readonly turnstileVerifier: ITurnstileVerifier,
    private readonly rateLimit: PublicRateLimit,
    private readonly writer: ReservationRequestWriter,
    private readonly clock: Clock,
  ) {}

  public async submit(input: ReservationRequestWrite, ip: string): Promise<ReservationRequestReceipt> {
    const receivedAt = this.verifyFuture(input);
    await this.admitCaller(input, ip);
    const id = await this.writer.insert(input, receivedAt);
    this.logger.log(`reservation.requested id=${id} scope=${input.scope}`);
    return this.toReceipt(id, input);
  }

  /** P-2: zod cannot see the request time, so "in the future" is checked here, before any counter. */
  private verifyFuture(input: ReservationRequestWrite): Date {
    const now = this.clock.now();
    if (Date.parse(input.startsAt) <= now.getTime()) throw requestInPast();
    return now;
  }

  /** P-3 / P-5 order: IP limit → bot check → phone limit. */
  private async admitCaller(input: ReservationRequestWrite, ip: string): Promise<void> {
    this.verifyAllowed(await this.rateLimit.hitPostIp(ip));
    await this.verifyNotBot(input.turnstileToken, ip);
    this.verifyAllowed(await this.rateLimit.hitPostPhone(input.guestPhone));
  }

  private verifyAllowed(result: IRateLimitResult): void {
    if (!result.allowed) throw new RateLimitedException(result.retryAfterSeconds);
  }

  private async verifyNotBot(token: string, ip: string): Promise<void> {
    if (!(await this.turnstileVerifier.verify(token, ip))) throw botCheckFailed();
  }

  private toReceipt(id: string, input: ReservationRequestWrite): ReservationRequestReceipt {
    return { id, status: 'requested', scope: input.scope, startsAt: new Date(input.startsAt).toISOString() };
  }
}
