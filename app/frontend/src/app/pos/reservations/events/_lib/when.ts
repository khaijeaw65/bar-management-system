// P-4: the form holds one Bangkok date and two clock times; the API holds two instants.
const OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;
// A fixed table: engines disagree on Thai short weekdays ("พฤ." in the browser, "พฤหัส" in Node).
const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const dayMonth = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });

export interface When {
  /** YYYY-MM-DD in Bangkok. */
  date: string;
  /** HH:MM */
  start: string;
  end: string;
}

/** The instant shifted so that its UTC parts read as the Bangkok wall clock. */
const wallClock = (iso: string) => new Date(Date.parse(iso) + OFFSET_MS).toISOString();

export function splitRange(startsAt: string, endsAt: string): When {
  const start = wallClock(startsAt);
  return { date: start.slice(0, 10), start: start.slice(11, 16), end: wallClock(endsAt).slice(11, 16) };
}

/** An end before the start is on the next day. */
export function joinRange({ date, start, end }: When): { startsAt: string; endsAt: string } {
  const endDate = end < start ? new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10) : date;
  return { startsAt: `${date}T${start}:00+07:00`, endsAt: `${endDate}T${end}:00+07:00` };
}

/** "พฤ. 10 ธ.ค." */
export function formatDay(iso: string): string {
  const local = new Date(wallClock(iso));
  return `${WEEKDAYS[local.getUTCDay()]} ${dayMonth.format(local)}`;
}

/** "10 ธ.ค." — no weekday. */
export function formatDayMonth(iso: string): string {
  return dayMonth.format(new Date(wallClock(iso)));
}

/** "พฤ. 10 ธ.ค. 21:00" */
export function formatWhen(iso: string): string {
  return `${formatDay(iso)} ${wallClock(iso).slice(11, 16)}`;
}
