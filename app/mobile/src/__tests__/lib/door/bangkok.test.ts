import { bangkokClock, bangkokLongDate, bangkokShortDate } from '../../../lib/door/bangkok';

describe('door Bangkok time (BRIEF-148 P-6)', () => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/Los_Angeles';
  });
  afterAll(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it('formats clock and dates at +07:00 whatever the phone zone', () => {
    expect(bangkokClock('2026-12-12T13:14:00.000Z')).toBe('20:14');
    expect(bangkokClock('2026-12-12T17:30:00.000Z')).toBe('00:30');
    expect(bangkokShortDate('2026-12-12T13:00:00.000Z')).toBe('ส. 12 ธ.ค.');
    expect(bangkokShortDate('2026-12-12T18:00:00.000Z')).toBe('อา. 13 ธ.ค.');
    expect(bangkokLongDate('2026-11-14T13:00:00.000Z')).toBe('ส. 14 พ.ย. 2569');
  });
});
