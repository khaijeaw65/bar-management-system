import { isBeyondHorizon, monthIndex, monthsAhead } from './booking-horizon.js';

describe('booking horizon', () => {
  it('counts months across a year end, from a month or a date', () => {
    expect(monthIndex('2027-01')).toBe(monthIndex('2027-01-31'));
    expect(monthsAhead('2027-01-01', '2026-12-31')).toBe(1);
    expect(monthsAhead('2026-11', '2026-12-12')).toBe(-1);
  });

  it('keeps the whole horizon month open and closes the next one', () => {
    expect(isBeyondHorizon('2027-06-30', '2026-12-12', 6)).toBe(false);
    expect(isBeyondHorizon('2027-07-01', '2026-12-12', 6)).toBe(true);
    expect(isBeyondHorizon('2026-12-12', '2026-12-12', 0)).toBe(false);
  });
});
