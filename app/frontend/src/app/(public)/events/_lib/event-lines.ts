import type { PublicTicketSale } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";
import { bangkokMoment, dayLabel } from "./bangkok";

// P-4: the event card's date line and ticket line.

/** "ส. 12 ธ.ค. · 20:00" (Bangkok). */
export function eventDateLine(startsAt: string): string {
  const { date, clock } = bangkokMoment(startsAt);
  return `${dayLabel(date)} · ${clock}`;
}

/** "฿300" for whole baht, else "฿350.50". */
export function priceLabel(price: string): string {
  const baht = Number(price);
  return Number.isInteger(baht) ? `฿${baht.toLocaleString("en-US")}` : formatTHB(price);
}

export type SaleLine =
  | { soldOut: true }
  | { soldOut: false; text: string; earlyBird: boolean };

/** The early-bird price while its window is open; "ขายหมดแล้ว" at 0 seats. */
export function saleLine(sale: PublicTicketSale, now: Date): SaleLine {
  if (sale.available === 0) return { soldOut: true };
  const earlyBird =
    sale.earlyBirdPrice !== null && sale.earlyBirdUntil !== null && Date.parse(sale.earlyBirdUntil) > now.getTime();
  const price = earlyBird && sale.earlyBirdPrice !== null ? sale.earlyBirdPrice : sale.price;
  return { soldOut: false, text: `${priceLabel(price)} · เหลือ ${sale.available} ใบ`, earlyBird };
}
