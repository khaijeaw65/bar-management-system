import type { ExecutionContext } from '@nestjs/common';
import type { PublicRateLimit } from '../../application/public-rate-limit.js';
import type { IRateLimitResult } from '../../application/public-rate-limit.types.js';
import { RateLimitedException } from '../../application/rate-limited.exception.js';
import { PublicRateLimitGuard } from './public-rate-limit.guard.js';

function limiter(result: IRateLimitResult, seen: string[]): PublicRateLimit {
  const fake: Pick<PublicRateLimit, 'hitGet'> = {
    hitGet: async (ip: string) => {
      seen.push(ip);
      return result;
    },
  };
  return fake as PublicRateLimit;
}

function context(ip: string, headers: Record<string, string>): ExecutionContext {
  const http = {
    getRequest: () => ({ ip }),
    getResponse: () => ({ setHeader: (name: string, value: string) => (headers[name] = value) }),
  };
  return { switchToHttp: () => http } as ExecutionContext;
}

describe('PublicRateLimitGuard', () => {
  it('lets a request under the limit through, counted on its IP', async () => {
    const seen: string[] = [];
    const headers: Record<string, string> = {};
    const guard = new PublicRateLimitGuard(limiter({ allowed: true }, seen));
    expect(await guard.canActivate(context('203.0.113.1', headers))).toBe(true);
    expect(seen).toEqual(['203.0.113.1']);
    expect(headers).toEqual({});
  });

  it('sets Retry-After and throws 429 RATE_LIMITED over the limit', async () => {
    const headers: Record<string, string> = {};
    const guard = new PublicRateLimitGuard(limiter({ allowed: false, retryAfterSeconds: 37 }, []));
    const rejected = guard.canActivate(context('203.0.113.1', headers));
    await expect(rejected).rejects.toBeInstanceOf(RateLimitedException);
    await expect(rejected).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 37 });
    expect(headers).toEqual({ 'Retry-After': '37' });
  });
});
