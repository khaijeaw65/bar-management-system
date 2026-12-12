// The month math of the booking horizon (BRIEF-093 P-8, BRIEF-101 P-4), shared by the public availability
// read and guest requests so both open exactly the same months.

/** `YYYY-MM` or `YYYY-MM-DD` → a running month number (year × 12 + month − 1). */
export function monthIndex(dateOrMonth: string): number {
  return Number(dateOrMonth.slice(0, 4)) * 12 + Number(dateOrMonth.slice(5, 7)) - 1;
}

/** Whole months from today's business month to the target's (negative = past). */
export function monthsAhead(target: string, today: string): number {
  return monthIndex(target) - monthIndex(today);
}

/** Open up to and including the horizon month: 0 ≤ months ahead ≤ `bookingHorizonMonths`. */
export function isBeyondHorizon(target: string, today: string, bookingHorizonMonths: number): boolean {
  return monthsAhead(target, today) > bookingHorizonMonths;
}
