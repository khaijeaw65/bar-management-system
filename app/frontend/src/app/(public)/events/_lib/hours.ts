import type { VenueHours, VenueHoursDay } from "@bar/contracts";
import { bangkokMoment, pick, WEEKDAYS_FULL, WEEKDAYS_SHORT } from "./bangkok";

// P-2 (BRIEF-150), BRIEF-152 P-5 / P-6: the hero's open-now line and the hours card, from the venue's weekly hours at the Bangkok clock.
// A close at or before the open means after midnight: 02:00 belongs to the evening before.

/** Sunday first, as `Date.getUTCDay()`. */
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const ROW_LABELS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const overnight = (day: VenueHoursDay) => minutesOf(day.close) <= minutesOf(day.open);
const dayAt = (hours: VenueHours, weekday: number) => hours[pick(DAY_KEYS, weekday)];

export function openNowLine(hours: VenueHours, now: Date): string | null {
  const { weekday, clock } = bangkokMoment(now);
  const minutes = minutesOf(clock);
  const yesterday = dayAt(hours, weekday - 1);
  if (!yesterday.closed && overnight(yesterday) && minutes < minutesOf(yesterday.close)) {
    return `เปิดอยู่ · ปิด ${yesterday.close}`;
  }
  const today = dayAt(hours, weekday);
  if (!today.closed && minutes < minutesOf(today.open)) return `เปิดวันนี้ ${today.open}`;
  if (!today.closed && (overnight(today) || minutes < minutesOf(today.close))) return `เปิดอยู่ · ปิด ${today.close}`;
  return nextOpenLine(hours, weekday);
}

function nextOpenLine(hours: VenueHours, weekday: number): string | null {
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const day = dayAt(hours, weekday + ahead);
    if (!day.closed) return `ปิดอยู่ · เปิด${pick(WEEKDAYS_FULL, weekday + ahead)} ${day.open}`;
  }
  return null;
}

/** The hours when the week has an open day to list; a venue that set none has nothing to show. */
export function listedHours(hours: VenueHours | null): VenueHours | null {
  return hours !== null && DAY_KEYS.some((key) => !hours[key].closed) ? hours : null;
}

/** "วันนี้ พฤ. 18:00 – 02:00" — the Bangkok calendar day, the same day the hours card marks. */
export function todayLine(hours: VenueHours, now: Date): string {
  const { weekday } = bangkokMoment(now);
  const day = dayAt(hours, weekday);
  return day.closed ? "วันนี้ปิด" : `วันนี้ ${pick(WEEKDAYS_SHORT, weekday)} ${day.open} – ${day.close}`;
}

export interface HoursRow {
  label: string;
  /** "18:00 – 02:00" or "ปิด" */
  text: string;
  closed: boolean;
  isToday: boolean;
}

/** อา … ส, today (Bangkok calendar day) marked. */
export function hoursRows(hours: VenueHours, now: Date): HoursRow[] {
  const { weekday } = bangkokMoment(now);
  return DAY_KEYS.map((key, index) => {
    const day = hours[key];
    return {
      label: pick(ROW_LABELS, index),
      text: day.closed ? "ปิด" : `${day.open} – ${day.close}`,
      closed: day.closed,
      isToday: index === weekday,
    };
  });
}
