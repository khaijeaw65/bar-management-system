import { Injectable } from '@nestjs/common';
import { VenueSettingsService } from '../../../venue/application/venue-settings.service.js';
import type { IBookingSettings } from '../../domain/events.types.js';
import { IVenueBookingSettings } from '../../domain/ports/venue-booking-settings.port.js';

/** Delegates to the venue module, which owns the `venue` row (P-9, approved cross-module import). */
@Injectable()
export class VenueBookingSettingsAdapter implements IVenueBookingSettings {
  public constructor(private readonly venueSettingsService: VenueSettingsService) {}

  public async bookingSettings(): Promise<IBookingSettings> {
    return await this.venueSettingsService.bookingSettings();
  }

  public async updateBookingSettings(settings: IBookingSettings): Promise<void> {
    await this.venueSettingsService.updateBookingSettings(settings);
  }

  public async businessDayCutoff(): Promise<string> {
    return (await this.venueSettingsService.businessDayRule()).cutoff;
  }
}
