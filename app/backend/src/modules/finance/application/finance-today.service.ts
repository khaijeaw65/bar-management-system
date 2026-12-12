import { Injectable } from '@nestjs/common';
import { businessDate } from '../../../common/business-date.js';
import { Clock } from '../../../common/clock.js';
import { VenueSettingsService } from '../../venue/application/venue-settings.service.js';

/** Today's business date (P-7): months and template ends follow business days, not the calendar clock. */
@Injectable()
export class FinanceTodayService {
  public constructor(
    private readonly venueSettingsService: VenueSettingsService,
    private readonly clock: Clock,
  ) {}

  public async today(): Promise<string> {
    const settings = await this.venueSettingsService.get();
    return businessDate(this.clock.now(), settings.businessDayCutoff);
  }
}
