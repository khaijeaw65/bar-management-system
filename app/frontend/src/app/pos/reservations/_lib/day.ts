// A fixed table: engines disagree on Thai short weekdays ("พฤ." in the browser, "พฤหัส" in Node).
const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const dayMonth = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });

/** A business date "2026-12-10" → "พฤ. 10 ธ.ค." */
export function dayTitle(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]} ${dayMonth.format(day)}`;
}
