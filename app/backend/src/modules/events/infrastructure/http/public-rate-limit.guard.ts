import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PublicRateLimit } from '../../application/public-rate-limit.js';
import { RateLimitedException } from '../../application/rate-limited.exception.js';
import { clientIp } from './client-ip.js';

/**
 * 120 public GETs per IP per minute (BRIEF-101 P-6). Runs after the global guards, which let `@Public`
 * through. Over the limit: `Retry-After` is set, then 429 — before the handler, so no Cache-Control.
 */
@Injectable()
export class PublicRateLimitGuard implements CanActivate {
  public constructor(private readonly rateLimit: PublicRateLimit) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const result = await this.rateLimit.hitGet(clientIp(http.getRequest<Request>()));
    if (result.allowed) return true;
    http.getResponse<Response>().setHeader('Retry-After', String(result.retryAfterSeconds));
    throw new RateLimitedException(result.retryAfterSeconds);
  }
}
