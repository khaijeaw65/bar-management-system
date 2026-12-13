import type { Reservation } from "@bar/contracts";

// BRIEF-116 P-7: warnings are POS timers on booked rows only — the POS never releases a table by itself.
export type Warning = "soon" | "late";

const FIVE_MIN_MS = 5 * 60_000;

const within = (now: number, at: number) => now >= at - FIVE_MIN_MS && now < at;

/** late: release passed · soon: 5 minutes before the start or the release · else none (no release → never late). */
export function warningOf(row: Reservation, now: number): Warning | null {
  if (row.status !== "booked") return null;
  const release = row.releaseAt === null ? null : Date.parse(row.releaseAt);
  if (release !== null && release <= now) return "late";
  if (within(now, Date.parse(row.startsAt))) return "soon";
  if (release !== null && within(now, release)) return "soon";
  return null;
}

const WEIGHT: Record<Warning, number> = { late: 0, soon: 1 };
const weightOf = (warning: Warning | null) => (warning === null ? 2 : WEIGHT[warning]);

/** Most urgent first: late, then soon, then by start, then by id. */
export function byUrgency(now: number): (a: Reservation, b: Reservation) => number {
  return (a, b) =>
    weightOf(warningOf(a, now)) - weightOf(warningOf(b, now)) ||
    Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
    a.id.localeCompare(b.id);
}

/** The warned rows, most urgent first. */
export function warnedRows(rows: readonly Reservation[], now: number): Reservation[] {
  return rows.filter((row) => warningOf(row, now) !== null).sort(byUrgency(now));
}

/** "T2 + T3" — labels exactly as the API gives them (P-3). */
export function seatLabels(row: Reservation): string {
  return row.seats.map((seat) => seat.label).join(" + ");
}

export const WARNING_LABEL: Record<Warning, string> = { soon: "อีก 5 นาที", late: "เลยเวลาปล่อย" };

/** P-8 Toast title: "เลยเวลาปล่อย · T7 คุณเอฟ" — a whole bar says เหมาร้าน in place of seats. */
export function warningTitle(row: Reservation, warning: Warning): string {
  const where = row.scope === "whole_bar" ? "เหมาร้าน" : seatLabels(row);
  return `${WARNING_LABEL[warning]} · ${where} ${row.guestName}`;
}

export type WarningMap = ReadonlyMap<string, Warning>;

export function warningMap(rows: readonly Reservation[], now: number): Map<string, Warning> {
  const map = new Map<string, Warning>();
  for (const row of rows) {
    const warning = warningOf(row, now);
    if (warning) map.set(row.id, warning);
  }
  return map;
}

/** P-8: rows that entered soon or late (or went soon → late) since the previous evaluation, most urgent first. */
export function changedRows(rows: readonly Reservation[], previous: WarningMap, now: number): Reservation[] {
  return warnedRows(rows, now).filter((row) => previous.get(row.id) !== warningOf(row, now));
}
