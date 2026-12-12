import type { Request } from 'express';

/**
 * The caller's address as Express resolves it with `trust proxy` 1 (BRIEF-101 P-6): the right-most
 * X-Forwarded-For entry the ALB added. `ip` is absent only once the socket has closed; such calls share
 * one bucket rather than skip the limit.
 */
export function clientIp(request: Request): string {
  return request.ip ?? 'unknown';
}
