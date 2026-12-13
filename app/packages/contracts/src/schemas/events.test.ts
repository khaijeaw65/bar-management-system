import { ApiErrorDataSchema } from './api-error.js';
import { ErrorCodeSchema } from './errors.js';
import {
  CapacityBelowSoldDataSchema,
  CreateEventCategorySchema,
  EventReportSchema,
  EventSchema,
  EventReportUnavailableDataSchema,
  EventWriteSchema,
  PublicEventSchema,
  PublicTicketSaleSchema,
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
    ['unknown key', { ...VALID_EVENT, ticketsSold: 0 }],
  ])('refuses %s', (_label, body) => {
    expect(EventWriteSchema.safeParse(body).success).toBe(false);
  });
});

describe('EventWriteSchema sale keys (BRIEF-140 P-4)', () => {
  const SALE = {
    ticketPrice: '300.00',
    earlyBirdPrice: '250',
    earlyBirdUntil: '2027-01-10T14:00:00.000Z',
    capacity: 80,
    maxPerOrder: 6,
    maxPerPhone: 10,
  };

  it('takes the form without any sale key, so the current editor keeps working', () => {
    const parsed = EventWriteSchema.parse(VALID_EVENT);
    expect(parsed.ticketPrice).toBeUndefined();
    expect(parsed.maxPerOrder).toBeUndefined();
  });

  it('takes every sale key, and null for price, early bird and capacity', () => {
    expect(EventWriteSchema.parse({ ...VALID_EVENT, ...SALE })).toMatchObject(SALE);
    const cleared = { ticketPrice: null, earlyBirdPrice: null, earlyBirdUntil: null, capacity: null };
    expect(EventWriteSchema.parse({ ...VALID_EVENT, ...cleared })).toMatchObject(cleared);
  });

  it.each([
    ['maxPerOrder', 0, 'ใส่ได้ 1–50 ใบ'],
    ['maxPerPhone', 51, 'ใส่ได้ 1–50 ใบ'],
    ['maxPerOrder', 2.5, 'ใส่ได้ 1–50 ใบ'],
    ['maxPerPhone', null, undefined],
    ['capacity', 0, 'จำนวนที่นั่งต้องเป็น 1–10000'],
    ['capacity', 10001, 'จำนวนที่นั่งต้องเป็น 1–10000'],
    ['ticketPrice', '-1', 'จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง'],
    ['earlyBirdUntil', 'tomorrow', undefined],
  ])('refuses %s = %s', (key, value, message) => {
    const result = EventWriteSchema.safeParse({ ...VALID_EVENT, [key]: value });
    expect(result.success).toBe(false);
    if (message) expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe('EventSchema sale fields and CapacityBelowSoldDataSchema (BRIEF-140 P-4)', () => {
  const EVENT = {
    id: '22222222-2222-4222-8222-222222222222',
    kind: 'ticketed',
    categoryId: null,
    categoryName: null,
    title: 'Vinyl Night',
    posterKey: null,
    posterUrl: null,
    description: null,
    startsAt: '2027-01-15T13:00:00.000Z',
    endsAt: '2027-01-15T18:00:00.000Z',
    performer: null,
    performerFee: null,
    status: 'draft',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    ticketPrice: '300.00',
    earlyBirdPrice: null,
    earlyBirdUntil: null,
    capacity: 72,
    maxPerOrder: 6,
    maxPerPhone: 10,
    ticketsSold: 68,
    ticketsHeld: 4,
  };

  it('carries the six sale values and the two counts', () => {
    expect(EventSchema.parse(EVENT)).toEqual(EVENT);
    expect(EventSchema.safeParse({ ...EVENT, ticketsHeld: undefined }).success).toBe(false);
    expect(EventSchema.safeParse({ ...EVENT, ticketsSold: -1 }).success).toBe(false);
  });

  it('is part of ApiErrorDataSchema with the field, minimum and both counts', () => {
    const data = { field: 'capacity', minimum: 72, sold: 68, held: 4 };
    expect(CapacityBelowSoldDataSchema.parse(data)).toEqual(data);
    expect(ApiErrorDataSchema.safeParse(data).success).toBe(true);
    expect(CapacityBelowSoldDataSchema.safeParse({ ...data, field: 'title' }).success).toBe(false);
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

describe('PublicTicketSaleSchema (DR-066, BRIEF-141 P-8)', () => {
  const SALE = {
    price: '300.00',
    earlyBirdPrice: '250.00',
    earlyBirdUntil: '2027-01-10T13:00:00.000Z',
    maxPerOrder: 6,
    maxPerPhone: 10,
    available: 3,
  };
  const EVENT_ROW = {
    id: CATEGORY_ID,
    kind: 'ticketed',
    categoryName: null,
    title: 'Vinyl Night',
    posterUrl: null,
    description: null,
    startsAt: '2027-01-15T13:00:00.000Z',
    endsAt: '2027-01-15T18:00:00.000Z',
    performer: null,
  };

  it('carries price, early bird, caps and seats left; early bird may be null', () => {
    expect(PublicTicketSaleSchema.parse(SALE)).toEqual(SALE);
    expect(PublicTicketSaleSchema.safeParse({ ...SALE, earlyBirdPrice: null, earlyBirdUntil: null }).success).toBe(true);
  });

  it('never reports negative seats', () => {
    expect(PublicTicketSaleSchema.safeParse({ ...SALE, available: -1 }).success).toBe(false);
  });

  it('is required on a public event row, as a block or null', () => {
    expect(PublicEventSchema.safeParse({ ...EVENT_ROW, sale: SALE }).success).toBe(true);
    expect(PublicEventSchema.safeParse({ ...EVENT_ROW, sale: null }).success).toBe(true);
    expect(PublicEventSchema.safeParse(EVENT_ROW).success).toBe(false);
  });
});
