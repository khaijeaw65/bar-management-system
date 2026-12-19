// Door screens show Bangkok time whatever the phone's zone (P-6). Asia/Bangkok has no DST, so a fixed +07:00 is exact.
// Tables copied from the web's public events page (app/frontend/src/app/(public)/events/_lib/bangkok.ts).
const OFFSET_MS = 7 * 3600_000;
const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** Sunday first, as `Date.getUTCDay()`. */
const WEEKDAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function pick<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new RangeError(`no item ${index} in a list of ${list.length}`);
  return item;
}

function wall(iso: string): Date {
  return new Date(new Date(iso).getTime() + OFFSET_MS);
}

/** "20:14" */
export function bangkokClock(iso: string): string {
  return wall(iso).toISOString().slice(11, 16);
}

/** "ส. 12 ธ.ค." */
export function bangkokShortDate(iso: string): string {
  const d = wall(iso);
  return `${pick(WEEKDAYS_SHORT, d.getUTCDay())} ${d.getUTCDate()} ${pick(MONTHS_SHORT, d.getUTCMonth())}`;
}

/** "ส. 14 พ.ย. 2569" — Buddhist year */
export function bangkokLongDate(iso: string): string {
  return `${bangkokShortDate(iso)} ${wall(iso).getUTCFullYear() + 543}`;
}
