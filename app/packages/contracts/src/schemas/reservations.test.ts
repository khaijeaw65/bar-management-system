import { describe, expect, it } from 'vitest';
import { ApiErrorDataSchema } from './api-error.js';
import {
  ReservationArriveSchema,
  ReservationExtendSchema,
  ReservationListQuerySchema,
  ReservationSeatsWriteSchema,
  WholeBarWriteSchema,
} from './reservations.js';

const SEAT = '11111111-1111-4111-8111-111111111111';
const OTHER_SEAT = '22222222-2222-4222-8222-222222222222';
const STARTS = '2027-01-15T20:00:00+07:00';

const seats = {
  tableSeatIds: [SEAT],
  startsAt: STARTS,
  releaseAt: '2027-01-15T21:00:00+07:00',
  guestName: '  คุณเอ ',
  guestPhone: '081-234-5678',
  headcount: 4,
  note: null,
};

const wholeBar = {
  startsAt: '2027-01-15T19:00:00+07:00',
  endsAt: '2027-01-16T02:00:00+07:00',
  guestName: 'งานวันเกิด',
  guestPhone: null,
  headcount: 30,
  note: null,
};

describe('ReservationSeatsWriteSchema', () => {
  it('takes a full form and trims the name', () => {
    expect(ReservationSeatsWriteSchema.parse(seats).guestName).toBe('คุณเอ');
    expect(ReservationSeatsWriteSchema.safeParse({ ...seats, releaseAt: null, guestPhone: null }).success).toBe(true);
    expect(ReservationSeatsWriteSchema.safeParse({ ...seats, tableSeatIds: [SEAT, OTHER_SEAT] }).success).toBe(true);
  });

  it('refuses bad seats, windows, headcounts, phones and extra keys', () => {
    const bad = [
      { ...seats, tableSeatIds: [] },
      { ...seats, tableSeatIds: [SEAT, SEAT] },
      { ...seats, tableSeatIds: Array.from({ length: 21 }, () => crypto.randomUUID()) },
      { ...seats, releaseAt: STARTS },
      { ...seats, releaseAt: '2027-01-16T09:00:01+07:00' },
      { ...seats, headcount: 0 },
      { ...seats, headcount: 501 },
      { ...seats, guestPhone: 'abc' },
      { ...seats, guestPhone: '       ' },
      { ...seats, guestName: ' ' },
      { ...seats, note: 'x'.repeat(1001) },
      { ...seats, endsAt: STARTS },
    ];
    for (const body of bad) expect(ReservationSeatsWriteSchema.safeParse(body).success).toBe(false);
    const { guestPhone: _guestPhone, ...withoutPhone } = seats;
    expect(ReservationSeatsWriteSchema.safeParse(withoutPhone).success).toBe(false);
  });

  it('allows a release exactly 12 hours after the start', () => {
    expect(ReservationSeatsWriteSchema.safeParse({ ...seats, releaseAt: '2027-01-16T08:00:00+07:00' }).success).toBe(true);
  });
});

describe('WholeBarWriteSchema', () => {
  it('takes up to 24 hours after a later start, nothing else', () => {
    expect(WholeBarWriteSchema.safeParse(wholeBar).success).toBe(true);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, endsAt: wholeBar.startsAt }).success).toBe(false);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, endsAt: '2027-01-16T19:00:01+07:00' }).success).toBe(false);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, tableSeatIds: [SEAT] }).success).toBe(false);
    expect(WholeBarWriteSchema.safeParse({ ...wholeBar, releaseAt: null }).success).toBe(false);
  });
});

describe('ReservationExtendSchema / ReservationArriveSchema', () => {
  it('takes 15, 30 or 60 minutes and a seat uuid', () => {
    for (const minutes of [15, 30, 60]) expect(ReservationExtendSchema.safeParse({ minutes }).success).toBe(true);
    expect(ReservationExtendSchema.safeParse({ minutes: 45 }).success).toBe(false);
    expect(ReservationArriveSchema.safeParse({ tableSeatId: SEAT }).success).toBe(true);
    expect(ReservationArriveSchema.safeParse({ tableSeatId: 'T1' }).success).toBe(false);
  });
});

describe('ReservationListQuerySchema', () => {
  it('takes a forward range of at most 31 days', () => {
    expect(ReservationListQuerySchema.safeParse({ from: '2027-01-01T00:00:00Z', to: '2027-02-01T00:00:00Z' }).success).toBe(true);
    expect(ReservationListQuerySchema.safeParse({ from: '2027-01-01T00:00:00Z', to: '2027-02-01T00:00:01Z' }).success).toBe(false);
    expect(ReservationListQuerySchema.safeParse({ from: '2027-01-02T00:00:00Z', to: '2027-01-01T00:00:00Z' }).success).toBe(false);
    expect(ReservationListQuerySchema.safeParse({ from: 'bad', to: '2027-01-01T00:00:00Z' }).success).toBe(false);
  });
});

describe('RESERVATION_CONFLICT error data', () => {
  it('is part of ApiErrorDataSchema', () => {
    const overlapping = [{ id: SEAT, guestName: 'คุณเอ', startsAt: '2027-01-15T13:00:00.000Z', seats: ['T1'] }];
    expect(ApiErrorDataSchema.safeParse({ overlapping }).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse({ overlapping: [] }).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse({ overlapping: [{ id: SEAT }] }).success).toBe(false);
  });
});
