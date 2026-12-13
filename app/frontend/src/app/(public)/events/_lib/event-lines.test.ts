import type { PublicTicketSale } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { eventDateLine, priceLabel, saleLine } from "./event-lines";

const NOW = new Date("2026-12-10T12:56:00Z");
const sale: PublicTicketSale = {
  price: "300.00",
  earlyBirdPrice: null,
  earlyBirdUntil: null,
  maxPerOrder: 6,
  maxPerPhone: 6,
  available: 8,
};

describe("event lines", () => {
  it("date line in Bangkok", () => {
    expect(eventDateLine("2026-12-12T13:00:00.000Z")).toBe("ส. 12 ธ.ค. · 20:00");
    expect(eventDateLine("2026-12-15T19:45:00.000Z")).toBe("พ. 16 ธ.ค. · 02:45");
  });

  it("whole baht drop the satang", () => {
    expect(priceLabel("300.00")).toBe("฿300");
    expect(priceLabel("1200.00")).toBe("฿1,200");
    expect(priceLabel("350.50")).toBe("฿350.50");
  });

  it("sale line: price and seats left, early bird while open, sold out at 0", () => {
    expect(saleLine(sale, NOW)).toEqual({ soldOut: false, text: "฿300 · เหลือ 8 ใบ", earlyBird: false });
    const early = { ...sale, earlyBirdPrice: "250.00", earlyBirdUntil: "2026-12-11T00:00:00Z" };
    expect(saleLine(early, NOW)).toEqual({ soldOut: false, text: "฿250 · เหลือ 8 ใบ", earlyBird: true });
    expect(saleLine({ ...early, earlyBirdUntil: "2026-12-10T00:00:00Z" }, NOW)).toMatchObject({ earlyBird: false });
    expect(saleLine({ ...sale, available: 0 }, NOW)).toEqual({ soldOut: true });
  });
});
