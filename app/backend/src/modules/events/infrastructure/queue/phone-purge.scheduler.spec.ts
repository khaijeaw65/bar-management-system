import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PhonePurgeScheduler } from './phone-purge.scheduler.js';

describe('PhonePurgeScheduler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('upserts one scheduler: 04:00 Bangkok daily, 3 attempts a minute apart, bounded job history', async () => {
    const upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
    const queue: Pick<Queue, 'upsertJobScheduler'> = { upsertJobScheduler };
    await new PhonePurgeScheduler(queue as Queue).onApplicationBootstrap();
    expect(upsertJobScheduler.mock.calls).toEqual([
      [
        'reservation-phone-purge',
        { pattern: '0 4 * * *', tz: 'Asia/Bangkok' },
        {
          name: 'purge',
          opts: { attempts: 3, backoff: { type: 'fixed', delay: 60_000 }, removeOnComplete: true, removeOnFail: { count: 30 } },
        },
      ],
    ]);
  });

  it('logs and lets the app boot when Redis refuses the upsert', async () => {
    const errors: string[] = [];
    vi.spyOn(Logger.prototype, 'error').mockImplementation((message: unknown) => {
      errors.push(String(message));
    });
    const queue: Pick<Queue, 'upsertJobScheduler'> = {
      upsertJobScheduler: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    };
    await expect(new PhonePurgeScheduler(queue as Queue).onApplicationBootstrap()).resolves.toBeUndefined();
    expect(errors).toEqual(['reservation.phone_purge scheduler not set: ECONNREFUSED']);
  });
});
