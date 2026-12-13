import type { PublicEvent, PublicTicketSale } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";
import { bangkokMoment, dayLabel } from "../../../_lib/bangkok";

// P-1 / P-2: which view the buy page shows, the price of one seat now, and the event's lines.

export interface SeatPrice {
  unit: string;
  /** Under the price, e.g. "Early bird ถึง ส. 5 ธ.ค. (ปกติ ฿300.00)". */
  note: string;
}

/** The early-bird price while its window is open (the same rule as `saleLine`). */
export function seatPrice(sale: PublicTicketSale, now: number): SeatPrice {
  if (sale.earlyBirdPrice === null || sale.earlyBirdUntil === null) return { unit: sale.price, note: "ต่อใบ" };
  if (Date.parse(sale.earlyBirdUntil) <= now) {
    return { unit: sale.price, note: `ต่อใบ · Early bird ${formatTHB(sale.earlyBirdPrice)} หมดแล้ว` };
  }
  const until = dayLabel(bangkokMoment(sale.earlyBirdUntil).date);
  return { unit: sale.earlyBirdPrice, note: `Early bird ถึง ${until} (ปกติ ${formatTHB(sale.price)})` };
}

export type BuyView = "pay" | "not_found" | "sold_out" | "form";

/**
 * P-1 (Rev 4): an id that is unknown or not on sale is not found; then a kept hold shows the pay step — the guest's
 * own seats may be the last ones — before the started and sold-out rules.
 */
export function buyView(event: PublicEvent | undefined, hasHold: boolean, now: number): BuyView {
  if (!event || event.sale === null) return "not_found";
  if (hasHold) return "pay";
  if (Date.parse(event.startsAt) <= now) return "not_found";
  return event.sale.available === 0 ? "sold_out" : "form";
}

/** "ส. 12 ธ.ค. 2569 · 20:00" (Bangkok, Buddhist year). */
export function eventStartLine(startsAt: string): string {
  const { date, clock } = bangkokMoment(startsAt);
  return `${dayLabel(date)} ${Number(date.slice(0, 4)) + 543} · ${clock}`;
}

/** "… · 20:00–01:00 · THE LOFT BAR"; the venue is left out until it is known. */
export function eventWhenLine(event: PublicEvent, venueName: string | null): string {
  const line = `${eventStartLine(event.startsAt)}–${bangkokMoment(event.endsAt).clock}`;
  return venueName === null ? line : `${line} · ${venueName}`;
}
