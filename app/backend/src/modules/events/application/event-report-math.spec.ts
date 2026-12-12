import { averageMoney, percentAgainst, subtractMoney } from './event-report-math.js';

describe('event report math (BRIEF-109 P-7)', () => {
  it('averages in satang, half up, and is null with no weeks', () => {
    expect(averageMoney(['1000.00', '1500.00', '2000.00', '1201.00'])).toBe('1425.25');
    expect(averageMoney(['0.01', '0.02'])).toBe('0.02');
    expect(averageMoney(['0.01', '0.01', '0.02'])).toBe('0.01');
    expect(averageMoney([])).toBeNull();
  });

  it('subtracts to signed money and never writes -0.00', () => {
    expect(subtractMoney('3000.00', '1425.25')).toBe('1574.75');
    expect(subtractMoney('19170.00', '20000.00', '500.00')).toBe('-1330.00');
    expect(subtractMoney('5.00', '5.00')).toBe('0.00');
  });

  it('rounds the percent to one decimal half away from zero', () => {
    expect(percentAgainst('1574.75', '1425.25')).toBe('110.5');
    expect(percentAgainst('-830.00', '20000.00')).toBe('-4.2');
    expect(percentAgainst('830.00', '20000.00')).toBe('4.2');
    expect(percentAgainst('-1200.00', '29000.00')).toBe('-4.1');
    expect(percentAgainst('0.00', '100.00')).toBe('0.0');
    expect(percentAgainst('-0.01', '1000.00')).toBe('0.0');
    expect(percentAgainst('100.00', '0.00')).toBeNull();
  });
});
