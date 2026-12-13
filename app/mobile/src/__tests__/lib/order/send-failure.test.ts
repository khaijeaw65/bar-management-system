import { ApiError } from '../../../lib/api/client';
import { toSendFailure } from '../../../lib/order/send-failure';

const BEER = 'f4000001-0000-4000-8000-000000000001';

describe('toSendFailure (brief §2 failure table)', () => {
  it.each([
    ['no response / timeout', new ApiError(0, 'NETWORK_ERROR', 'timeout'), { kind: 'network' }, false],
    ['5xx', new ApiError(503, 'API_ERROR', 'down'), { kind: 'network' }, false],
    ['409 CONFLICT', new ApiError(409, 'CONFLICT', 'in progress'), { kind: 'network' }, false],
    ['409 IDEMPOTENCY_KEY_REUSED', new ApiError(409, 'IDEMPOTENCY_KEY_REUSED', 'reused'), { kind: 'network' }, true],
    ['409 INVALID_STATE_TRANSITION', new ApiError(409, 'INVALID_STATE_TRANSITION', 'closed'), { kind: 'closed' }, false],
    ['404', new ApiError(404, 'NOT_FOUND', 'missing'), { kind: 'closed' }, false],
    ['403', new ApiError(403, 'FORBIDDEN', 'no'), { kind: 'forbidden' }, false],
    ['400', new ApiError(400, 'VALIDATION_ERROR', 'ไม่พบรายการ'), { kind: 'rejected', message: 'ไม่พบรายการ' }, true],
    ['429', new ApiError(429, 'RATE_LIMITED', 'ช้าลงหน่อย'), { kind: 'rejected', message: 'ช้าลงหน่อย' }, true],
    ['not an ApiError (unreadable 201)', new Error('parse'), { kind: 'network' }, false],
  ])('%s', (_name, error, failure, dropKey) => {
    expect(toSendFailure(error)).toEqual({ failure, dropKey });
  });

  it('409 ITEM_UNAVAILABLE carries the unavailable lines', () => {
    const lines = [{ variantId: BEER, reason: 'sold_out' }];
    expect(toSendFailure(new ApiError(409, 'ITEM_UNAVAILABLE', 'หมด', { details: lines }))).toEqual({
      failure: { kind: 'unavailable', lines },
      dropKey: false,
    });
  });
});
