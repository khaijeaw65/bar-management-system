import { createHash } from 'node:crypto';
import type { RedisConfigService } from '../../../providers/config/redis/config.service.js';
import { RedisService } from '../../../providers/redis/redis.service.js';
import { PublicRateLimit } from './public-rate-limit.js';

interface IFakeRedis {
  keys: string[];
  windows: number[];
  service: RedisService;
}

/**
 * A real (never connected, lazyConnect) client whose MULTI is queued as usual but answered by `exec`:
 * `SET NX EX` → `INCR` → `TTL`. The SET calls are recorded to check the key and window.
 */
function fakeRedis(exec: () => Promise<[Error | null, unknown][] | null>): IFakeRedis {
  const config: Pick<RedisConfigService, 'url'> = { url: 'redis://127.0.0.1:1' };
  const service = new RedisService(config as RedisConfigService);
  const pipeline = service.client.multi();
  const set = vi.spyOn(pipeline, 'set');
  vi.spyOn(pipeline, 'exec').mockImplementation(exec);
  vi.spyOn(service.client, 'multi').mockReturnValue(pipeline);
  return {
    get keys() {
      return set.mock.calls.map((call) => String(call[0]));
    },
    get windows() {
      return set.mock.calls.map((call) => Number(call[3]));
    },
    service,
  };
}

function counting(hits: number, ttl: number): () => Promise<[Error | null, unknown][]> {
  return async () => [[null, 'OK'], [null, hits], [null, ttl]];
}

function sha(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('PublicRateLimit', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows 120 GETs per IP per minute and reports the window left on the 121st', async () => {
    const allowed = fakeRedis(counting(120, 59));
    expect(await new PublicRateLimit(allowed.service).hitGet('203.0.113.1')).toEqual({ allowed: true });
    expect(allowed.keys).toEqual(['public:get:ip:203.0.113.1']);
    expect(allowed.windows).toEqual([60]);
    const blocked = fakeRedis(counting(121, 42));
    expect(await new PublicRateLimit(blocked.service).hitGet('203.0.113.1')).toEqual({ allowed: false, retryAfterSeconds: 42 });
  });

  it('allows 5 POSTs per IP per 10 minutes', async () => {
    const fifth = fakeRedis(counting(5, 600));
    expect(await new PublicRateLimit(fifth.service).hitPostIp('203.0.113.1')).toEqual({ allowed: true });
    expect(fifth.keys).toEqual(['public:post:ip:203.0.113.1']);
    expect(fifth.windows).toEqual([600]);
    const sixth = fakeRedis(counting(6, 300));
    expect(await new PublicRateLimit(sixth.service).hitPostIp('203.0.113.1')).toEqual({ allowed: false, retryAfterSeconds: 300 });
  });

  it('allows 3 per phone per day under a hash of the digits, +66 and 0 sharing one bucket', async () => {
    const local = fakeRedis(counting(3, 86_400));
    expect(await new PublicRateLimit(local.service).hitPostPhone('080-000-0001')).toEqual({ allowed: true });
    const international = fakeRedis(counting(4, 100));
    expect(await new PublicRateLimit(international.service).hitPostPhone('+66 80 000 0001')).toEqual({
      allowed: false,
      retryAfterSeconds: 100,
    });
    expect(local.keys).toEqual([`public:post:phone:${sha('0800000001')}`]);
    expect(international.keys).toEqual(local.keys);
    expect(local.windows).toEqual([86_400]);
  });

  it('allows 5 holds per phone per hour under its own key, +66 and 0 sharing one bucket (BRIEF-141 P-2)', async () => {
    const fifth = fakeRedis(counting(5, 3600));
    expect(await new PublicRateLimit(fifth.service).hitHoldPhone('081-234-5678')).toEqual({ allowed: true });
    const sixth = fakeRedis(counting(6, 1200));
    expect(await new PublicRateLimit(sixth.service).hitHoldPhone('+66 81 234 5678')).toEqual({
      allowed: false,
      retryAfterSeconds: 1200,
    });
    expect(fifth.keys).toEqual([`public:hold:phone:${sha('0812345678')}`]);
    expect(sixth.keys).toEqual(fifth.keys);
    expect(fifth.windows).toEqual([3600]);
  });

  it('allows 10 slip POSTs per IP per 10 minutes under its own key (BRIEF-142 P-1)', async () => {
    const tenth = fakeRedis(counting(10, 600));
    expect(await new PublicRateLimit(tenth.service).hitSlipIp('203.0.113.7')).toEqual({ allowed: true });
    expect(tenth.keys).toEqual(['public:slip:ip:203.0.113.7']);
    expect(tenth.windows).toEqual([600]);
    const eleventh = fakeRedis(counting(11, 480));
    expect(await new PublicRateLimit(eleventh.service).hitSlipIp('203.0.113.7')).toEqual({ allowed: false, retryAfterSeconds: 480 });
  });

  it('reports at least 1 second when the key has no TTL left', async () => {
    const expiring = fakeRedis(counting(200, -2));
    expect(await new PublicRateLimit(expiring.service).hitGet('203.0.113.1')).toEqual({ allowed: false, retryAfterSeconds: 1 });
  });

  it('fails open when Redis errors or discards the transaction', async () => {
    const failing = fakeRedis(async () => {
      throw new Error('ECONNREFUSED');
    });
    expect(await new PublicRateLimit(failing.service).hitPostIp('203.0.113.1')).toEqual({ allowed: true });
    const discarded = fakeRedis(async () => null);
    expect(await new PublicRateLimit(discarded.service).hitGet('203.0.113.1')).toEqual({ allowed: true });
  });
});
