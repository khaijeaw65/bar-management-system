import { measureLoss } from './loss-math.js';

describe('measureLoss (BRIEF-094 P-2)', () => {
  it('measures 600 used of 700 as 100 missing, 14.29 % — over a 10 % threshold', () => {
    expect(measureLoss({ intervalDelta: '-600.000', containerSize: '700.000', thresholdPct: '10.00' })).toEqual({
      used: '600.000',
      size: '700.000',
      missing: '100.000',
      pct: '14.29',
      overThreshold: true,
      soldBeyond: false,
    });
  });

  it('keeps 14.29 % under a 15 % threshold and 5.71 % under 10 %', () => {
    expect(measureLoss({ intervalDelta: '-600', containerSize: '700', thresholdPct: '15' }).overThreshold).toBe(false);
    expect(measureLoss({ intervalDelta: '-660', containerSize: '700', thresholdPct: '10.00' })).toMatchObject({
      missing: '40.000',
      pct: '5.71',
      overThreshold: false,
    });
  });

  it('flags only a pct strictly above the threshold', () => {
    expect(measureLoss({ intervalDelta: '-900', containerSize: '1000', thresholdPct: '10' })).toMatchObject({
      pct: '10.00',
      overThreshold: false,
    });
    expect(measureLoss({ intervalDelta: '-899.9', containerSize: '1000', thresholdPct: '10' })).toMatchObject({
      pct: '10.01',
      overThreshold: true,
    });
  });

  it('rounds the percentage half up', () => {
    expect(measureLoss({ intervalDelta: '-550', containerSize: '700', thresholdPct: '10' }).pct).toBe('21.43');
    expect(measureLoss({ intervalDelta: '-650', containerSize: '700', thresholdPct: '10' }).pct).toBe('7.14');
    // 1 of 800 = 0.125 % → 0.13
    expect(measureLoss({ intervalDelta: '-799', containerSize: '800', thresholdPct: '10' }).pct).toBe('0.13');
  });

  it('marks sold beyond when more than the container was used: nothing missing, never flagged', () => {
    expect(measureLoss({ intervalDelta: '-900', containerSize: '700', thresholdPct: '0' })).toEqual({
      used: '900.000',
      size: '700.000',
      missing: '0.000',
      pct: '0.00',
      overThreshold: false,
      soldBeyond: true,
    });
  });

  it('treats exactly the container used as nothing missing and not sold beyond', () => {
    expect(measureLoss({ intervalDelta: '-700', containerSize: '700', thresholdPct: '10' })).toMatchObject({
      missing: '0.000',
      pct: '0.00',
      soldBeyond: false,
      overThreshold: false,
    });
  });

  it('floors a net give-back at 0 used, so missing never exceeds the size', () => {
    expect(measureLoss({ intervalDelta: '50.000', containerSize: '700', thresholdPct: '10' })).toMatchObject({
      used: '0.000',
      missing: '700.000',
      pct: '100.00',
    });
  });

  it('refuses a container size of 0 and a malformed threshold', () => {
    expect(() => measureLoss({ intervalDelta: '0', containerSize: '0', thresholdPct: '10' })).toThrow();
    expect(() => measureLoss({ intervalDelta: '0', containerSize: '700', thresholdPct: '-1' })).toThrow();
  });
});
