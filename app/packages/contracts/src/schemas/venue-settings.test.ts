import { VenueSettingsSchema } from './menu.js';
import { UpdateVenueSettingsSchema } from './venue-settings.js';

describe('UpdateVenueSettingsSchema', () => {
  it('accepts a partial body and trims the name', () => {
    expect(UpdateVenueSettingsSchema.parse({ name: '  Bar  ' })).toEqual({ name: 'Bar' });
    expect(UpdateVenueSettingsSchema.parse({ kitchenDisplayEnabled: false })).toEqual({
      kitchenDisplayEnabled: false,
    });
  });

  it.each(['25:00', '6:00', '06:60', '24:00', '06:00:00'])('rejects cut-off %s', (value) => {
    expect(UpdateVenueSettingsSchema.safeParse({ businessDayCutoff: value }).success).toBe(false);
  });

  it('accepts the boundary cut-offs', () => {
    expect(UpdateVenueSettingsSchema.safeParse({ businessDayCutoff: '00:00' }).success).toBe(true);
    expect(UpdateVenueSettingsSchema.safeParse({ businessDayCutoff: '23:59' }).success).toBe(true);
  });

  it('rejects an empty body, a blank name and a name over 200 chars', () => {
    expect(UpdateVenueSettingsSchema.safeParse({}).success).toBe(false);
    expect(UpdateVenueSettingsSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(UpdateVenueSettingsSchema.safeParse({ name: 'ก'.repeat(201) }).success).toBe(false);
  });

  it('accepts a loss threshold 0–100 with up to 2 decimals (BRIEF-094 P-10)', () => {
    expect(UpdateVenueSettingsSchema.parse({ lossThresholdPct: '12.5' })).toEqual({ lossThresholdPct: '12.5' });
    for (const value of ['0', '100', '100.00', '9.99']) {
      expect(UpdateVenueSettingsSchema.safeParse({ lossThresholdPct: value }).success).toBe(true);
    }
    for (const value of ['101', '100.01', '-1', '12.345', '1e2', '']) {
      expect(UpdateVenueSettingsSchema.safeParse({ lossThresholdPct: value }).success).toBe(false);
    }
  });
});

describe('VenueSettingsSchema bookingShowBeforeMin (DR-058)', () => {
  const venue = {
    name: 'Bar',
    slug: 'main',
    kitchenDisplayEnabled: false,
    businessDayCutoff: '06:00',
    counterQrEnabled: false,
    lossThresholdPct: '10.00',
    bookingShowBeforeMin: 60,
    depositPerHead: null,
    shiftCloseEnabled: false,
  };

  it('carries the whole minutes and refuses a reply without them', () => {
    expect(VenueSettingsSchema.parse(venue).bookingShowBeforeMin).toBe(60);
    const { bookingShowBeforeMin: _dropped, ...withoutField } = venue;
    expect(VenueSettingsSchema.safeParse(withoutField).success).toBe(false);
    expect(VenueSettingsSchema.safeParse({ ...venue, bookingShowBeforeMin: 1.5 }).success).toBe(false);
  });

  it('is never written through PATCH /venue/settings: the update schema strips it', () => {
    expect(UpdateVenueSettingsSchema.safeParse({ bookingShowBeforeMin: 45 }).success).toBe(false);
    expect(UpdateVenueSettingsSchema.parse({ name: 'Bar', bookingShowBeforeMin: 45 })).toEqual({ name: 'Bar' });
  });
});

describe('VenueSettingsSchema depositPerHead (DR-063)', () => {
  const venue = {
    name: 'Bar',
    slug: 'main',
    kitchenDisplayEnabled: false,
    businessDayCutoff: '06:00',
    counterQrEnabled: false,
    lossThresholdPct: '10.00',
    bookingShowBeforeMin: 60,
    shiftCloseEnabled: false,
  };

  it('carries a 2-decimal amount or null, and refuses a reply without it', () => {
    expect(VenueSettingsSchema.parse({ ...venue, depositPerHead: '100.00' }).depositPerHead).toBe('100.00');
    expect(VenueSettingsSchema.parse({ ...venue, depositPerHead: null }).depositPerHead).toBeNull();
    expect(VenueSettingsSchema.safeParse(venue).success).toBe(false);
    expect(VenueSettingsSchema.safeParse({ ...venue, depositPerHead: '100' }).success).toBe(false);
  });

  it('is never written through PATCH /venue/settings: the update schema strips it', () => {
    expect(UpdateVenueSettingsSchema.safeParse({ depositPerHead: '50.00' }).success).toBe(false);
    expect(UpdateVenueSettingsSchema.parse({ name: 'Bar', depositPerHead: '50.00' })).toEqual({ name: 'Bar' });
  });
});
