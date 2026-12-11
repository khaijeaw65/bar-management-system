import { DomainException } from '../../../common/domain-exception.js';

/** 429 RATE_LIMITED (PS3); the HTTP layer turns `retryAfterSeconds` into the `Retry-After` header. */
export class RateLimitedException extends DomainException {
  public constructor(public readonly retryAfterSeconds: number) {
    super('RATE_LIMITED', 'ส่งคำขอบ่อยเกินไป', 429);
  }
}
