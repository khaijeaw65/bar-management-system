import { act, renderHook } from '@testing-library/react-native';
import { useScanGate } from '../../hooks/useScanGate';

describe('useScanGate (BRIEF-148 P-5)', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-12T13:30:00Z') }));
  afterEach(() => jest.useRealTimers());

  it('lets one read through and ignores reads until released', async () => {
    const { result } = await renderHook(() => useScanGate());
    expect(result.current.tryStart('A2B3C4')).toBe(true);
    expect(result.current.tryStart('A2B3C4')).toBe(false);
    expect(result.current.tryStart('K7Q2MD')).toBe(false);
  });

  it('after release, the same text waits 3 s and another text goes through at once', async () => {
    const { result } = await renderHook(() => useScanGate());
    expect(result.current.tryStart('A2B3C4')).toBe(true);
    result.current.release();
    expect(result.current.tryStart('A2B3C4')).toBe(false);
    act(() => {
      jest.advanceTimersByTime(2999);
    });
    expect(result.current.tryStart('A2B3C4')).toBe(false);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.tryStart('A2B3C4')).toBe(true);
    result.current.release();
    expect(result.current.tryStart('K7Q2MD')).toBe(true);
  });
});
