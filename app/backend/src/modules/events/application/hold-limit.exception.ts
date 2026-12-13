import type { HoldLimitData } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';

/**
 * 409 HOLD_LIMIT (PS2, BRIEF-140 Q1). Same shape as RateLimitedException: the HTTP layer turns
 * `retryAfterSeconds` into the `Retry-After` header — set only for the per-phone hold rate (P-6).
 */
export class HoldLimitException extends DomainException {
  public constructor(
    public readonly limit: HoldLimitData,
    public readonly retryAfterSeconds: number | null,
  ) {
    super('HOLD_LIMIT', 'เกินจำนวนที่ซื้อได้', 409, limit);
  }
}
