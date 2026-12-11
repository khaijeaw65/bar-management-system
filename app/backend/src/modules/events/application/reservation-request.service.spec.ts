import type { ReservationRequestWrite } from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { DomainException } from '../../../common/domain-exception.js';
import { ITurnstileVerifier } from '../domain/ports/turnstile-verifier.port.js';
import type { PublicRateLimit } from './public-rate-limit.js';
import type { IRateLimitResult } from './public-rate-limit.types.js';
import { RateLimitedException } from './rate-limited.exception.js';
import type { ReservationRequestWriter } from './reservation-request-writer.js';
import { ReservationRequestService } from './reservation-request.service.js';

const NOW = new Date('2026-12-12T10:00:00.000Z');
const IP = '203.0.113.7';

class FixedClock extends Clock {
  public now(): Date {
    return NOW;
  }
}

class ScriptedVerifier extends ITurnstileVerifier {
  public pass = true;
  public readonly calls: Array<{ token: string; ip: string }> = [];

  public async verify(token: string, ip: string): Promise<boolean> {
    this.calls.push({ token, ip });
    return this.pass;
  }
}

interface IHarness {
  service: ReservationRequestService;
  verifier: ScriptedVerifier;
  steps: string[];
  inserted: Array<{ input: ReservationRequestWrite; receivedAt: Date }>;
}

function harness(limits: { ip?: IRateLimitResult; phone?: IRateLimitResult } = {}): IHarness {
  const steps: string[] = [];
  const inserted: IHarness['inserted'] = [];
  const verifier = new ScriptedVerifier();
  const rateLimit: Pick<PublicRateLimit, 'hitPostIp' | 'hitPostPhone'> = {
    hitPostIp: async (ip) => {
      steps.push(`ip:${ip}`);
      return limits.ip ?? { allowed: true };
    },
    hitPostPhone: async (phone) => {
      steps.push(`phone:${phone}`);
      return limits.phone ?? { allowed: true };
    },
  };
  const writer: Pick<ReservationRequestWriter, 'insert'> = {
    insert: async (input, receivedAt) => {
      steps.push('insert');
      inserted.push({ input, receivedAt });
      return 'r1';
    },
  };
  const service = new ReservationRequestService(
    verifier,
    rateLimit as PublicRateLimit,
    writer as ReservationRequestWriter,
    new FixedClock(),
  );
  return { service, verifier, steps, inserted };
}

function seatRequest(startsAt = '2026-12-15T13:00:00.000Z'): ReservationRequestWrite {
  return {
    scope: 'seats',
    startsAt,
    guestName: 'ทดสอบ',
    guestPhone: '0800000001',
    headcount: 4,
    note: null,
    consent: true,
    turnstileToken: 'token-1',
  };
}

describe('ReservationRequestService', () => {
  it('runs IP limit → bot check → phone limit → insert and returns only the receipt', async () => {
    const h = harness();
    const receipt = await h.service.submit(seatRequest(), IP);
    expect(receipt).toEqual({ id: 'r1', status: 'requested', scope: 'seats', startsAt: '2026-12-15T13:00:00.000Z' });
    expect(h.steps).toEqual([`ip:${IP}`, 'phone:0800000001', 'insert']);
    expect(h.verifier.calls).toEqual([{ token: 'token-1', ip: IP }]);
    expect(h.inserted[0]?.receivedAt).toBe(NOW);
  });

  it('refuses a time already gone with 400 before any counter or call', async () => {
    const h = harness();
    await expect(h.service.submit(seatRequest(NOW.toISOString()), IP)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
    expect(h.steps).toEqual([]);
    expect(h.verifier.calls).toEqual([]);
  });

  it('stops at the IP limit with Retry-After seconds and no bot check', async () => {
    const h = harness({ ip: { allowed: false, retryAfterSeconds: 120 } });
    const rejected = h.service.submit(seatRequest(), IP);
    await expect(rejected).rejects.toBeInstanceOf(RateLimitedException);
    await expect(rejected).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 120 });
    expect(h.verifier.calls).toEqual([]);
    expect(h.inserted).toEqual([]);
  });

  it('fails closed on the bot check: 403 BOT_CHECK_FAILED, phone not counted, nothing written', async () => {
    const h = harness();
    h.verifier.pass = false;
    const rejected = h.service.submit(seatRequest(), IP);
    await expect(rejected).rejects.toBeInstanceOf(DomainException);
    await expect(rejected).rejects.toMatchObject({ code: 'BOT_CHECK_FAILED', status: 403 });
    expect(h.steps).toEqual([`ip:${IP}`]);
  });

  it('stops at the phone limit after the bot check', async () => {
    const h = harness({ phone: { allowed: false, retryAfterSeconds: 3600 } });
    await expect(h.service.submit(seatRequest(), IP)).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 3600 });
    expect(h.verifier.calls).toHaveLength(1);
    expect(h.inserted).toEqual([]);
  });
});
