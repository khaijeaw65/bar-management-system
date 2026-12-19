const TONIGHT_WINDOW_MS = 12 * 3600_000;

/** P-4: an event is คืนนี้ when it starts before now + 12 h. */
export function isTonight(startsAt: string, now: Date): boolean {
  return new Date(startsAt).getTime() < now.getTime() + TONIGHT_WINDOW_MS;
}
