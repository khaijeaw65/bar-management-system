import { z } from 'zod';
import { UnavailableLineSchema } from '@bar/contracts';
import { ApiError } from '../api/client';
import type { SendFailure } from './cart';

const UnavailableDataSchema = z.object({ details: z.array(UnavailableLineSchema).min(1) });

export interface FailureOutcome {
  failure: SendFailure;
  /** True when the next send must use a new key (`IDEMPOTENCY_KEY_REUSED`). */
  dropKey: boolean;
}

/**
 * Brief §2 failure table. Anything without a clear server answer (no response, timeout, 5xx, 409 CONFLICT,
 * an unreadable 201) is ambiguous: the order may exist, so the retry must reuse the key.
 */
export function toSendFailure(error: unknown): FailureOutcome {
  if (!(error instanceof ApiError)) return { failure: { kind: 'network' }, dropKey: false };
  if (error.status === 0 || error.status >= 500 || error.code === 'CONFLICT') {
    return { failure: { kind: 'network' }, dropKey: false };
  }
  if (error.code === 'IDEMPOTENCY_KEY_REUSED') return { failure: { kind: 'network' }, dropKey: true };
  if (error.code === 'ITEM_UNAVAILABLE') {
    const parsed = UnavailableDataSchema.safeParse(error.data);
    if (parsed.success) return { failure: { kind: 'unavailable', lines: parsed.data.details }, dropKey: false };
    return { failure: { kind: 'rejected', message: error.message }, dropKey: true };
  }
  if (error.code === 'INVALID_STATE_TRANSITION' || error.status === 404) {
    return { failure: { kind: 'closed' }, dropKey: false };
  }
  if (error.status === 403) return { failure: { kind: 'forbidden' }, dropKey: false };
  return { failure: { kind: 'rejected', message: error.message }, dropKey: true };
}
