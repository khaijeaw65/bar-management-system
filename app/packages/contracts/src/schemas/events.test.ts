import { ApiErrorDataSchema } from './api-error.js';
import { ErrorCodeSchema } from './errors.js';
import {
  CreateEventCategorySchema,
  EventReportSchema,
  EventReportUnavailableDataSchema,
  EventWriteSchema,
  ReorderVenuePhotosSchema,
  UpdateEventCategorySchema,
  VenueProfileWriteSchema,
  WholeBarAvailabilityQuerySchema,
} from './events.js';

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';

const VALID_EVENT = {
  kind: 'open',
  categoryId: CATEGORY_ID,
  title: '  DJ Night ',
  posterKey: null,
  description: null,
  startsAt: '2027-01-15T14:00:00.000Z',
  endsAt: '2027-01-15T19:00:00.000Z',
  performer: 'DJ A',
  performerFee: '3000',
};

const DAY = { open: '18:00', close: '02:00', closed: false };

const VALID_PROFILE = {
  name: ' Bar ',
  tagline: null,
  aboutText: null,
  coverPhotoKey: null,
  address: null,
  mapUrl: null,
  phone: '081-234-5678',
  lineOaUrl: null,
  email: null,
  socials: { instagram: 'https://instagram.com/bar' },
  hours: { mon: DAY, tue: DAY, wed: DAY, thu: DAY, fri: DAY, sat: DAY, sun: { ...DAY, closed: true } },
  gettingHereNote: null,
  privacyNotice: null,
  depositPerHead: '100.00',
  bookingShowBeforeMin: 60,
  bookingHorizonMonths: 6,
};

describe('Event category schemas', () => {
  it('trims a name and refuses one that is empty or longer than 50', () => {
    expect(CreateEventCategorySchema.parse({ name: ' Acoustic ' }).name).toBe('Acoustic');
    expect(CreateEventCategorySchema.safeParse({ name: '  ' }).success).toBe(false);
    expect(CreateEventCategorySchema.safeParse({ name: 'x'.repeat(51) }).success).toBe(false);
  });

  it('takes a partial PATCH and refuses unknown keys or a sort order out of range', () => {
    expect(UpdateEventCategorySchema.parse({ isActive: false })).toEqual({ isActive: false });
    expect(UpdateEventCategorySchema.safeParse({ color: 'red' }).success).toBe(false);
    expect(UpdateEventCategorySchema.safeParse({ sortOrder: 1000 }).success).toBe(false);
  });
});

describe('EventWriteSchema', () => {
  it('accepts the whole form and trims the title', () => {
    expect(EventWriteSchema.parse(VALID_EVENT).title).toBe('DJ Night');
  });

  it.each([
    ['private kind', { ...VALID_EVENT, kind: 'private' }],
    ['end not after start', { ...VALID_EVENT, endsAt: VALID_EVENT.startsAt }],
    ['blank title', { ...VALID_EVENT, title: '  ' }],
    ['negative fee', { ...VALID_EVENT, performerFee: '-1' }],
    ['three-decimal fee', { ...VALID_EVENT, performerFee: '1.005' }],
    ['missing key', { ...VALID_EVENT, posterKey: undefined }],
    ['unknown key', { ...VALID_EVENT, ticketPrice: '100.00' }],
  ])('refuses %s', (_label, body) => {
    expect(EventWriteSchema.safeParse(body).success).toBe(false);
  });
});

describe('VenueProfileWriteSchema', () => {
  it('accepts the whole form with nulls', () => {
    expect(VenueProfileWriteSchema.parse(VALID_PROFILE).name).toBe('Bar');
  });

  it.each([
    ['a missing weekday', { ...VALID_PROFILE, hours: { ...VALID_PROFILE.hours, sun: undefined } }],
    ['a bad clock', { ...VALID_PROFILE, hours: { ...VALID_PROFILE.hours, mon: { ...DAY, open: '25:00' } } }],
    ['a bad phone', { ...VALID_PROFILE, phone: 'call me' }],
    ['an unknown social', { ...VALID_PROFILE, socials: { tiktok: 'https://tiktok.com/@bar' } }],
    ['a horizon of 13 months', { ...VALID_PROFILE, bookingHorizonMonths: 13 }],
    ['show-before over 720', { ...VALID_PROFILE, bookingShowBeforeMin: 721 }],
    ['a null name', { ...VALID_PROFILE, name: null }],
  ])('refuses %s', (_label, body) => {
    expect(VenueProfileWriteSchema.safeParse(body).success).toBe(false);
  });
});

describe('ReorderVenuePhotosSchema (DR-055)', () => {
  const ids = (count: number) => Array.from({ length: count }, (_, index) => `11111111-1111-4111-8111-${String(index).padStart(12, '0')}`);

  it('accepts 0 to 8 ids', () => {
    expect(ReorderVenuePhotosSchema.parse({ ids: [] }).ids).toEqual([]);
    expect(ReorderVenuePhotosSchema.parse({ ids: ids(8) }).ids).toHaveLength(8);
  });

  it('refuses 9 ids with the gallery limit message', () => {
    const result = ReorderVenuePhotosSchema.safeParse({ ids: ids(9) });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['ใส่รูปได้ไม่เกิน 8 รูป']);
  });

  it.each([
    ['a missing ids', {}],
    ['a non-UUID id', { ids: ['abc'] }],
    ['an extra key', { ids: [], extra: 1 }],
  ])('refuses %s', (_label, body) => {
    expect(ReorderVenuePhotosSchema.safeParse(body).success).toBe(false);
  });
});

describe('WholeBarAvailabilityQuerySchema', () => {
  it('takes YYYY-MM only', () => {
    expect(WholeBarAvailabilityQuerySchema.parse({ month: '2027-02' }).month).toBe('2027-02');
    expect(WholeBarAvailabilityQuerySchema.safeParse({ month: '2026-13' }).success).toBe(false);
    expect(WholeBarAvailabilityQuerySchema.safeParse({}).success).toBe(false);
  });
});

describe('RESERVATION_NOT_OPEN error data', () => {
  it('is part of ApiErrorDataSchema', () => {
    expect(ApiErrorDataSchema.safeParse({ reason: 'beyond_horizon' }).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse({ reason: 'not_pending' }).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse({ reason: 'other' }).success).toBe(false);
  });
});

describe('EventReportSchema (BRIEF-109 P-7)', () => {
  const report = {
    eventId: CATEGORY_ID,
    startsAt: '2026-10-16T14:00:00.000Z',
    endsAt: '2026-10-16T19:00:00.000Z',
    revenue: '19170.00',
    performerFee: '500.00',
    baseline: {
      average: '20000.00',
      weeksUsed: 4,
      weeks: [
        { date: '2026-10-08', revenue: '20000.00', skipped: null },
        { date: '2026-10-01', revenue: null, skipped: 'event' },
      ],
    },
    vsBaseline: '-830.00',
    vsBaselinePercent: '-4.2',
    netAfterPerformer: '-1330.00',
    openBills: 0,
    final: true,
  };

  it('accepts negative figures and a null baseline', () => {
    expect(EventReportSchema.parse(report)).toEqual(report);
    const empty = {
      ...report,
      baseline: { average: null, weeksUsed: 0, weeks: [] },
      vsBaseline: null,
      vsBaselinePercent: null,
      netAfterPerformer: null,
    };
    expect(EventReportSchema.safeParse(empty).success).toBe(true);
  });

  it('refuses a percent with two decimals and a negative revenue', () => {
    expect(EventReportSchema.safeParse({ ...report, vsBaselinePercent: '-4.15' }).success).toBe(false);
    expect(EventReportSchema.safeParse({ ...report, revenue: '-1.00' }).success).toBe(false);
  });

  it('names the three unavailable reasons', () => {
    expect(EventReportUnavailableDataSchema.safeParse({ reason: 'not_started' }).success).toBe(true);
    expect(EventReportUnavailableDataSchema.safeParse({ reason: 'ended' }).success).toBe(false);
    expect(ErrorCodeSchema.options).toContain('EVENT_REPORT_UNAVAILABLE');
  });
});
