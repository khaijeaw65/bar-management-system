import { TransactionHost } from '@nestjs-cls/transactional';
import { VENUE_SETTINGS_CHANGED } from '@bar/contracts';
import type { AuditLogService } from '../../../common/audit/audit-log.service.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import type { PaymentGuard } from '../../payment/application/payment-guard.js';
import type { LockedVenueSettings, VenueRecord, VenueRepository } from '../domain/venue.repository.js';
import { VenueSettingsService } from './venue-settings.service.js';

const NOW = new Date('2026-10-22T16:00:00.000Z');
// What the database stamped on the save — not the service clock (DR-023).
const STORED_AT = new Date('2026-10-22T16:00:00.250Z');

const LOCKED: LockedVenueSettings = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'The Loft Bar',
  kitchenDisplayEnabled: false,
  businessDayCutoff: '06:00',
  counterQrEnabled: false,
  lossThresholdPct: '10.00',
  bookingShowBeforeMin: 60,
  depositPerHead: null,
  bookingHorizonMonths: 6,
};

const RECORD: VenueRecord = {
  name: LOCKED.name,
  slug: 'the-loft',
  kitchenDisplayEnabled: false,
  businessDayCutoff: '06:00:00',
  counterQrEnabled: false,
  lossThresholdPct: '10.00',
  bookingShowBeforeMin: 60,
  depositPerHead: null,
  bookingHorizonMonths: 6,
  shiftCloseEnabled: false,
  paymentMode: 'own_promptpay',
  promptpayId: null,
  promptpayIdType: null,
};

describe('VenueSettingsService cut-off grace', () => {
  let commitFails = false;

  beforeAll(() => {
    new TransactionHost({
      wrapWithTransaction: async (_options: unknown, fn: () => Promise<unknown>) => {
        const result = await fn();
        if (commitFails) throw new Error('commit failed');
        return result;
      },
      getFallbackInstance: () => ({}),
    } as never);
  });

  const venues = {
    findTheVenue: vi.fn(),
    lockTheVenue: vi.fn(),
    lockTheVenueShared: vi.fn(),
    lockTheVenueSettings: vi.fn(),
    saveSettings: vi.fn(),
    savePromptPay: vi.fn(),
  } satisfies VenueRepository;
  const auditLog = { record: vi.fn() };
  const notifications = { emitToStaff: vi.fn(), emitToPos: vi.fn() };

  function service(): VenueSettingsService {
    return new VenueSettingsService(
      venues,
      {} as PaymentGuard,
      auditLog as unknown as AuditLogService,
      notifications as unknown as NotificationsService,
      { now: () => NOW },
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    commitFails = false;
    venues.lockTheVenueSettings.mockResolvedValue({ ...LOCKED });
    venues.findTheVenue.mockResolvedValue({ ...RECORD });
    venues.saveSettings.mockResolvedValue(STORED_AT);
  });

  it('records the replaced cut-off once the save commits', async () => {
    const settings = service();
    await settings.updateSettings({ businessDayCutoff: '05:00' });

    expect((await settings.businessDayRule()).previous).toEqual({ cutoff: '06:00', changedAt: NOW });
    expect(notifications.emitToStaff).toHaveBeenCalledWith(VENUE_SETTINGS_CHANGED, expect.anything());
  });

  it('broadcasts the updated_at the database stamped, not the service clock (DR-023)', async () => {
    await service().updateSettings({ kitchenDisplayEnabled: true });

    expect(notifications.emitToStaff).toHaveBeenCalledWith(VENUE_SETTINGS_CHANGED, {
      settings: expect.anything(),
      updatedAt: STORED_AT.toISOString(),
    });
  });

  it('leaves the grace and the broadcast untouched when the commit fails', async () => {
    const settings = service();
    commitFails = true;

    await expect(settings.updateSettings({ businessDayCutoff: '05:00' })).rejects.toThrow('commit failed');

    expect((await settings.businessDayRule()).previous).toBeNull();
    expect(notifications.emitToStaff).not.toHaveBeenCalled();
  });

  it('keeps the grace when a save changes other fields only', async () => {
    const settings = service();
    await settings.updateSettings({ kitchenDisplayEnabled: true });

    expect((await settings.businessDayRule()).previous).toBeNull();
  });

  it('saves the loss threshold at 2 decimals and audits it (BRIEF-094 P-10)', async () => {
    await service().updateSettings({ lossThresholdPct: '12.5' });

    expect(venues.saveSettings).toHaveBeenCalledWith(LOCKED.id, { lossThresholdPct: '12.50' });
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({ changedFields: { loss_threshold_pct: { from: '10.00', to: '12.50' } } }),
    );
  });

  it('treats a threshold equal in value as no change (P-10)', async () => {
    await service().updateSettings({ lossThresholdPct: '10' });

    expect(venues.saveSettings).not.toHaveBeenCalled();
    expect(notifications.emitToStaff).not.toHaveBeenCalled();
  });

  it('saves changed booking settings, audits them and emits nothing (BRIEF-093 P-9)', async () => {
    await service().updateBookingSettings({ depositPerHead: '100', bookingShowBeforeMin: 90, bookingHorizonMonths: 6 });

    expect(venues.saveSettings).toHaveBeenCalledWith(LOCKED.id, { depositPerHead: '100.00', bookingShowBeforeMin: 90 });
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        changedFields: {
          deposit_per_head: { from: 'null', to: '100.00' },
          booking_show_before_min: { from: '60', to: '90' },
        },
      }),
    );
    expect(notifications.emitToStaff).not.toHaveBeenCalled();
  });

  it('writes nothing when the booking settings are equal in value (P-9)', async () => {
    venues.lockTheVenueSettings.mockResolvedValue({ ...LOCKED, depositPerHead: '100.00' });
    await service().updateBookingSettings({ depositPerHead: '100', bookingShowBeforeMin: 60, bookingHorizonMonths: 6 });

    expect(venues.saveSettings).not.toHaveBeenCalled();
    expect(auditLog.record).not.toHaveBeenCalled();
  });

  it('returns the booking show-before minutes on the POS settings (DR-058)', async () => {
    venues.findTheVenue.mockResolvedValue({ ...RECORD, bookingShowBeforeMin: 45 });
    expect(await service().get()).toEqual({
      name: 'The Loft Bar',
      slug: 'the-loft',
      kitchenDisplayEnabled: false,
      businessDayCutoff: '06:00',
      counterQrEnabled: false,
      lossThresholdPct: '10.00',
      bookingShowBeforeMin: 45,
      depositPerHead: null,
      shiftCloseEnabled: false,
    });
  });

  it('returns the deposit per head on the POS settings (DR-063)', async () => {
    venues.findTheVenue.mockResolvedValue({ ...RECORD, depositPerHead: '100.00' });
    expect((await service().get()).depositPerHead).toBe('100.00');
  });

  it('carries the shift-close flag from the venue row (BRIEF-130 P-1)', async () => {
    venues.findTheVenue.mockResolvedValue({ ...RECORD, shiftCloseEnabled: true });
    expect((await service().get()).shiftCloseEnabled).toBe(true);
  });

  it('reads the booking settings from the venue row', async () => {
    expect(await service().bookingSettings()).toEqual({ depositPerHead: null, bookingShowBeforeMin: 60, bookingHorizonMonths: 6 });
  });
});
