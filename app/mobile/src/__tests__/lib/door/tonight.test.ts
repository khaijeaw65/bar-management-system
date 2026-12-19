import { isTonight } from '../../../lib/door/tonight';

describe('คืนนี้ rule (BRIEF-148 P-4)', () => {
  const now = new Date('2026-12-12T13:30:00Z');
  it('is true when the event starts before now + 12 h', () => {
    expect(isTonight('2026-12-12T13:00:00.000Z', now)).toBe(true);
    expect(isTonight('2026-12-13T01:29:59.000Z', now)).toBe(true);
  });
  it('is false from exactly 12 h on', () => {
    expect(isTonight('2026-12-13T01:30:00.000Z', now)).toBe(false);
    expect(isTonight('2026-12-19T13:00:00.000Z', now)).toBe(false);
  });
});
