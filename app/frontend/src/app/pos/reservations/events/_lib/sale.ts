import { CapacityBelowSoldDataSchema, type Event } from "@bar/contracts";
import { ApiError } from "@/lib/api/errors";

const OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

/**
 * P-3: early bird runs through the whole picked day, so the API keeps the next midnight in Bangkok.
 * `date` is YYYY-MM-DD.
 */
export function earlyBirdUntilOf(date: string | null): string | null {
  if (date === null) return null;
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  return `${next}T00:00:00+07:00`;
}

/** The picked day back from `earlyBirdUntil`: one day before, read on the Bangkok wall clock. */
export function earlyBirdDayOf(until: string | null): string | null {
  if (until === null) return null;
  return new Date(Date.parse(until) + OFFSET_MS - DAY_MS).toISOString().slice(0, 10);
}

/** The board's "(จบแล้ว)". */
export const earlyBirdOver = (until: string | null, now: number): boolean => until !== null && Date.parse(until) <= now;

/** P-1: the line under the section; a new event has nothing sold or held. */
export function saleHint(event: Pick<Event, "ticketsSold" | "ticketsHeld"> | null): string {
  if (event === null || event.ticketsSold + event.ticketsHeld === 0) {
    return "ยังไม่เริ่มขาย · บันทึกพร้อมอีเวนต์ · หลังเริ่มขาย ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น";
  }
  return `เริ่มขายแล้ว: ขายแล้ว ${event.ticketsSold} · ถือที่อยู่ ${event.ticketsHeld} · ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น`;
}

/** P-4: the API's message when seats would drop below sold + held, or null for any other refusal. */
export function capacityRefusal(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") return null;
  return CapacityBelowSoldDataSchema.safeParse(error.data).success ? error.message : null;
}
