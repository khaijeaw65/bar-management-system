import { act } from '@testing-library/react-native';

/** BRIEF-148 clock: 2026-12-12T13:30:00Z = 20:30 in Bangkok (§3). */
export const DOOR_NOW = new Date('2026-12-12T13:30:00Z');

export function useDoorClock(): void {
  jest.useFakeTimers({ now: DOOR_NOW });
}

/** Lets the 300 ms mock delay and the following renders run. */
export async function settle(ms = 400): Promise<void> {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
  // Effects started by what the first pass rendered (a query that needs the event list) run once act has exited.
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
}
