import { addDays, dayLabel } from "./bangkok";

// P-3: whole-bar nights from today to today + 30 days, at most three, above the hero.
const WINDOW_DAYS = 30;
const MAX_DATES = 3;

export interface PrivateBannerCopy {
  title: string;
  body: string;
}

/** `closedDates` from this month's and next month's availability; null = no banner. */
export function privateBanner(closedDates: readonly string[], today: string): PrivateBannerCopy | null {
  const last = addDays(today, WINDOW_DAYS);
  const dates = [...new Set(closedDates)]
    .filter((date) => date >= today && date <= last)
    .sort()
    .slice(0, MAX_DATES)
    .map(dayLabel);
  if (dates.length === 0) return null;
  return {
    title: `${joinDates(dates)} ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)`,
    body: "ร้านถูกจองเหมาทั้งร้านคืนนั้น · วันอื่นจองโต๊ะได้ตามปกติ",
  };
}

/** "ส. 19 ธ.ค. และ ส. 26 ธ.ค." — dates carry abbreviations, so "และ" stands apart (board `PH.privLine`). */
function joinDates(dates: readonly string[]): string {
  if (dates.length < 2) return dates.join("");
  return `${dates.slice(0, -1).join(" ")} และ ${dates.slice(-1).join("")}`;
}
