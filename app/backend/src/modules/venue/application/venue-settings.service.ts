import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import {
  VENUE_SETTINGS_CHANGED,
  type UpdateVenuePaymentSettings,
  type UpdateVenueSettings,
  type VenuePaymentSettings,
  type VenueSettings,
} from '@bar/contracts';
import { Clock } from '../../../common/clock.js';
import { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { AuditRecord } from '../../../common/audit/audit-log.types.js';
import { DomainException } from '../../../common/domain-exception.js';
import { hhmm } from '../../../common/time-label.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { PaymentGuard } from '../../payment/application/payment-guard.js';
import {
  VenueRepository,
  type BusinessDayRule,
  type LockedVenue,
  type LockedVenueSettings,
  type VenueSettingsPatch,
  type StoredPromptPay,
  type VenueBookingSettings,
  type VenuePaymentAccount,
  type VenueRecord,
} from '../domain/venue.repository.js';
import { maskPromptPayId, normalizePromptPayId } from './promptpay-id.js';
import type { StoredSettings } from './venue-settings.types.js';

@Injectable()
export class VenueSettingsService {
  public constructor(
    private readonly venues: VenueRepository,
    private readonly paymentGuard: PaymentGuard,
    private readonly auditLog: AuditLogService,
    private readonly notifications: NotificationsService,
    private readonly clock: Clock,
  ) {}

  /** Cut-off changes apply from the next business day: the day open at the change keeps the old cut-off (BRIEF-035 Q1 A). Held in memory, so a restart applies the new cut-off at once. */
  private previousCutoff: BusinessDayRule['previous'] = null;

  public async get(): Promise<VenueSettings> {
    const venue = await this.requireVenue();
    return {
      name: venue.name,
      slug: venue.slug,
      kitchenDisplayEnabled: venue.kitchenDisplayEnabled,
      businessDayCutoff: hhmm(venue.businessDayCutoff),
      counterQrEnabled: venue.counterQrEnabled,
      lossThresholdPct: venue.lossThresholdPct,
      bookingShowBeforeMin: venue.bookingShowBeforeMin,
      depositPerHead: venue.depositPerHead,
      shiftCloseEnabled: venue.shiftCloseEnabled,
    };
  }

  public async businessDayRule(): Promise<BusinessDayRule> {
    const venue = await this.requireVenue();
    return { cutoff: hhmm(venue.businessDayCutoff), previous: this.previousCutoff };
  }

  public async updateSettings(input: UpdateVenueSettings): Promise<VenueSettings> {
    const outcome = await this.storeSettings(input);
    // After the commit, so a rolled-back save leaves neither the grace nor a broadcast behind.
    if (outcome.replacedCutoff !== null) {
      this.previousCutoff = { cutoff: outcome.replacedCutoff, changedAt: this.clock.now() };
    }
    if (outcome.updatedAt) {
      this.notifications.emitToStaff(VENUE_SETTINGS_CHANGED, {
        settings: outcome.settings,
        updatedAt: outcome.updatedAt.toISOString(),
      });
    }
    return outcome.settings;
  }

  /** BRIEF-093 P-9: read for GET /venue-profile. */
  public async bookingSettings(): Promise<VenueBookingSettings> {
    const venue = await this.requireVenue();
    return {
      depositPerHead: venue.depositPerHead,
      bookingShowBeforeMin: venue.bookingShowBeforeMin,
      bookingHorizonMonths: venue.bookingHorizonMonths,
    };
  }

  /**
   * BRIEF-093 P-9: joins the caller's transaction (the venue-profile save) and writes the same audit row as
   * updateSettings. No WebSocket emit: the VenueSettings payload carries no booking settings (Rev 2).
   */
  @Transactional()
  public async updateBookingSettings(input: VenueBookingSettings): Promise<void> {
    const venue = await this.lockVenueSettings();
    const patch = this.bookingChangesOf(venue, input);
    await this.saveBookingChanges(venue, patch);
  }

  public async lockedPaymentAccount(): Promise<VenuePaymentAccount> {
    const venue = await this.venues.lockTheVenueShared();
    if (!venue) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    return {
      paymentMode: venue.paymentMode,
      promptpayId: venue.promptpayId,
      promptpayIdType: venue.promptpayIdType,
    };
  }

  public async getPaymentSettings(): Promise<VenuePaymentSettings> {
    return this.present(await this.requireVenue());
  }

  public updatePaymentSettings(input: UpdateVenuePaymentSettings): Promise<VenuePaymentSettings> {
    return this.storePromptPay(normalizePromptPayId(input.promptpayId, input.promptpayIdType));
  }

  @Transactional()
  private async storePromptPay(stored: StoredPromptPay): Promise<VenuePaymentSettings> {
    const venue = await this.lockVenue();
    await this.paymentGuard.assertNoPaymentInFlightForVenue();
    if (this.isSamePromptPay(venue, stored)) return this.present(venue);
    await this.venues.savePromptPay(venue.id, stored);
    await this.auditLog.record(this.changeOf(venue, stored));
    return this.present({ ...venue, ...stored });
  }

  @Transactional()
  private async storeSettings(
    input: UpdateVenueSettings,
  ): Promise<StoredSettings> {
    const venue = await this.venues.lockTheVenueSettings();
    if (!venue) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    const patch = this.changesOf(venue, input);
    if (Object.keys(patch).length === 0) {
      return { settings: await this.get(), updatedAt: null, replacedCutoff: null };
    }
    const updatedAt = await this.venues.saveSettings(venue.id, patch);
    await this.auditLog.record(this.settingsChangeOf(venue, patch));
    const replacedCutoff = patch.businessDayCutoff === undefined ? null : venue.businessDayCutoff;
    return { settings: await this.get(), updatedAt, replacedCutoff };
  }

  private changesOf(venue: LockedVenueSettings, input: UpdateVenueSettings): VenueSettingsPatch {
    const patch: VenueSettingsPatch = {};
    if (input.name !== undefined && input.name !== venue.name) patch.name = input.name;
    if (input.businessDayCutoff !== undefined && input.businessDayCutoff !== venue.businessDayCutoff) {
      patch.businessDayCutoff = input.businessDayCutoff;
    }
    if (
      input.kitchenDisplayEnabled !== undefined &&
      input.kitchenDisplayEnabled !== venue.kitchenDisplayEnabled
    ) {
      patch.kitchenDisplayEnabled = input.kitchenDisplayEnabled;
    }
    if (input.counterQrEnabled !== undefined && input.counterQrEnabled !== venue.counterQrEnabled) {
      patch.counterQrEnabled = input.counterQrEnabled;
    }
    if (this.isThresholdChange(venue, input.lossThresholdPct)) {
      patch.lossThresholdPct = Number(input.lossThresholdPct).toFixed(2);
    }
    return patch;
  }

  private async lockVenueSettings(): Promise<LockedVenueSettings> {
    const venue = await this.venues.lockTheVenueSettings();
    if (!venue) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    return venue;
  }

  private async saveBookingChanges(venue: LockedVenueSettings, patch: VenueSettingsPatch): Promise<void> {
    if (Object.keys(patch).length === 0) return;
    await this.venues.saveSettings(venue.id, patch);
    await this.auditLog.record(this.settingsChangeOf(venue, patch));
  }

  private bookingChangesOf(venue: LockedVenueSettings, input: VenueBookingSettings): VenueSettingsPatch {
    const patch: VenueSettingsPatch = {};
    if (this.isDepositChange(venue.depositPerHead, input.depositPerHead)) {
      patch.depositPerHead = input.depositPerHead === null ? null : Number(input.depositPerHead).toFixed(2);
    }
    if (input.bookingShowBeforeMin !== venue.bookingShowBeforeMin) {
      patch.bookingShowBeforeMin = input.bookingShowBeforeMin;
    }
    if (input.bookingHorizonMonths !== venue.bookingHorizonMonths) {
      patch.bookingHorizonMonths = input.bookingHorizonMonths;
    }
    return patch;
  }

  // Compared as numbers, so "100" against a stored "100.00" is no change.
  private isDepositChange(stored: string | null, requested: string | null): boolean {
    if (stored === null || requested === null) return stored !== requested;
    return Number(stored) !== Number(requested);
  }

  // P-10: compared as numbers, so "12.5" against a stored "12.50" is no change.
  private isThresholdChange(venue: LockedVenueSettings, lossThresholdPct: string | undefined): boolean {
    if (lossThresholdPct === undefined) return false;
    return Number(lossThresholdPct) !== Number(venue.lossThresholdPct);
  }

  private settingsChangeOf(venue: LockedVenueSettings, patch: VenueSettingsPatch): AuditRecord {
    const columns: Record<keyof VenueSettingsPatch, string> = {
      name: 'name',
      businessDayCutoff: 'business_day_cutoff',
      kitchenDisplayEnabled: 'kitchen_display_enabled',
      counterQrEnabled: 'counter_qr_enabled',
      lossThresholdPct: 'loss_threshold_pct',
      bookingShowBeforeMin: 'booking_show_before_min',
      depositPerHead: 'deposit_per_head',
      bookingHorizonMonths: 'booking_horizon_months',
    };
    const changedFields: AuditRecord['changedFields'] = {};
    for (const key of Object.keys(patch) as (keyof VenueSettingsPatch)[]) {
      changedFields[columns[key]] = { from: String(venue[key]), to: String(patch[key]) };
    }
    return { entity: 'venue', entityId: venue.id, action: 'UPDATE', changedFields };
  }

  private async requireVenue(): Promise<VenueRecord> {
    const venue = await this.venues.findTheVenue();
    if (!venue) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    return venue;
  }

  private async lockVenue(): Promise<LockedVenue> {
    const venue = await this.venues.lockTheVenue();
    if (!venue) throw new DomainException('NOT_FOUND', 'ไม่พบร้าน', 404);
    return venue;
  }

  private isSamePromptPay(venue: LockedVenue, stored: StoredPromptPay): boolean {
    return venue.promptpayId === stored.promptpayId && venue.promptpayIdType === stored.promptpayIdType;
  }

  private present(venue: VenuePaymentAccount): VenuePaymentSettings {
    return {
      paymentMode: venue.paymentMode,
      promptpayIdType: venue.promptpayIdType,
      promptpayIdMasked: maskPromptPayId(venue.promptpayId),
    };
  }

  private changeOf(venue: LockedVenue, stored: StoredPromptPay): AuditRecord {
    return {
      entity: 'venue',
      entityId: venue.id,
      action: 'UPDATE',
      changedFields: {
        promptpay_id: {
          from: maskPromptPayId(venue.promptpayId),
          to: maskPromptPayId(stored.promptpayId),
        },
        promptpay_id_type: { from: venue.promptpayIdType, to: stored.promptpayIdType },
      },
    };
  }
}
