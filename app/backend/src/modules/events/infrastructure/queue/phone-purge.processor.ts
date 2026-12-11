import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { PhonePurgeService } from '../../application/phone-purge.service.js';
import { PHONE_PURGE_QUEUE } from './phone-purge.queue.js';

/** Runs in `api` until the worker split (DR-033 fallback), as PaymentExpiryProcessor. The job carries no data. */
@Processor(PHONE_PURGE_QUEUE)
export class PhonePurgeProcessor extends WorkerHost {
  public constructor(private readonly phonePurge: PhonePurgeService) {
    super();
  }

  public async process(_job: Job): Promise<void> {
    await this.phonePurge.purgeDuePhones();
  }
}
