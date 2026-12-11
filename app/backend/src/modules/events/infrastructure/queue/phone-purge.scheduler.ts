import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PHONE_PURGE_PATTERN, PHONE_PURGE_QUEUE, PHONE_PURGE_SCHEDULER_ID, PHONE_PURGE_TZ } from './phone-purge.queue.js';

const ONE_MINUTE_MS = 60_000;

/**
 * Upserts the daily purge on every boot (BRIEF-101 P-7): idempotent across boots and ECS tasks — one
 * scheduler id, so two tasks never schedule it twice. Redis down at boot → logged; the next boot retries.
 */
@Injectable()
export class PhonePurgeScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(PhonePurgeScheduler.name);

  public constructor(@InjectQueue(PHONE_PURGE_QUEUE) private readonly queue: Queue) {}

  public async onApplicationBootstrap(): Promise<void> {
    try {
      await this.queue.upsertJobScheduler(
        PHONE_PURGE_SCHEDULER_ID,
        { pattern: PHONE_PURGE_PATTERN, tz: PHONE_PURGE_TZ },
        {
          name: 'purge',
          opts: {
            attempts: 3,
            backoff: { type: 'fixed', delay: ONE_MINUTE_MS },
            removeOnComplete: true,
            removeOnFail: { count: 30 },
          },
        },
      );
    } catch (error) {
      this.logger.error(`reservation.phone_purge scheduler not set: ${error instanceof Error ? error.message : 'error'}`);
    }
  }
}
