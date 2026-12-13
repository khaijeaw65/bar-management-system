import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../../providers/redis/redis.service.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { normalisePhone } from './ticket-hold-fields.js';

// BRIEF-101 P-5 (Field, 2026-12-11): fixed windows per key.
const GET_PER_IP = { limit: 120, windowSeconds: 60 };
const POST_PER_IP = { limit: 5, windowSeconds: 600 };
const POST_PER_PHONE = { limit: 3, windowSeconds: 86_400 };
// BRIEF-141 P-2 (Field, 2026-12-13): its own key, so a booking request never uses a guest's ticket quota.
const HOLD_PER_PHONE = { limit: 5, windowSeconds: 3600 };
// BRIEF-142 P-1 (Field, 2026-12-13): a guest may rescan a slip a few times; the hold POST keeps its own limit.
const SLIP_PER_IP = { limit: 10, windowSeconds: 600 };

/**
 * Per-IP / per-phone limits on the public routes (P-5). Same fixed-window counter as CustomerThrottle, plus
 * the key's TTL for `Retry-After`. Redis holds only data that is fine to lose, so an outage lets guests
 * through (fails open) — the Turnstile check still fails closed. No raw phone in Redis: the key is a hash.
 */
@Injectable()
export class PublicRateLimit {
  private readonly logger = new Logger(PublicRateLimit.name);

  public constructor(private readonly redis: RedisService) {}

  public async hitGet(ip: string): Promise<IRateLimitResult> {
    return await this.hit(`public:get:ip:${ip}`, GET_PER_IP);
  }

  public async hitPostIp(ip: string): Promise<IRateLimitResult> {
    return await this.hit(`public:post:ip:${ip}`, POST_PER_IP);
  }

  public async hitPostPhone(phone: string): Promise<IRateLimitResult> {
    return await this.hit(`public:post:phone:${this.phoneHash(phone)}`, POST_PER_PHONE);
  }

  public async hitHoldPhone(phone: string): Promise<IRateLimitResult> {
    return await this.hit(`public:hold:phone:${this.phoneHash(phone)}`, HOLD_PER_PHONE);
  }

  public async hitSlipIp(ip: string): Promise<IRateLimitResult> {
    return await this.hit(`public:slip:ip:${ip}`, SLIP_PER_IP);
  }

  private async hit(key: string, rule: { limit: number; windowSeconds: number }): Promise<IRateLimitResult> {
    try {
      const results = await this.redis.client
        .multi()
        .set(key, 0, 'EX', rule.windowSeconds, 'NX')
        .incr(key)
        .ttl(key)
        .exec();
      const hits = results?.[1]?.[1];
      const ttl = results?.[2]?.[1];
      if (typeof hits !== 'number' || typeof ttl !== 'number') throw new Error('rate limit counter missing');
      if (hits <= rule.limit) return { allowed: true };
      return { allowed: false, retryAfterSeconds: Math.max(1, ttl) };
    } catch (error) {
      this.logger.warn(`rate limit ${key.split(':').slice(0, 3).join(':')} failed open: ${error instanceof Error ? error.message : 'error'}`);
      return { allowed: true };
    }
  }

  /** `+66 81…` and `081…` share one bucket — the same rule the ticket hold stores (BRIEF-141 P-2). */
  private phoneHash(phone: string): string {
    return createHash('sha256').update(normalisePhone(phone)).digest('hex');
  }
}
