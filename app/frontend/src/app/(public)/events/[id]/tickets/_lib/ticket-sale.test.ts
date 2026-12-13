import type { PublicEvent, PublicTicketSale } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { buySummary, checkBuy } from "./buy-check";
import { buyView, eventStartLine, eventWhenLine, seatPrice } from "./ticket-sale";

const NOW = Date.parse("2026-12-10T12:56:00Z");

const sale: PublicTicketSale = {
  price: "300.00",
  earlyBirdPrice: null,
  earlyBirdUntil: null,
  maxPerOrder: 6,
  maxPerPhone: 6,
  available: 8,
};

const event: PublicEvent = {
  id: "e1500000-0000-4000-8000-000000000002",
  kind: "ticketed",
  categoryName: "DJ",
  title: "Vinyl Night vol.3",
  posterUrl: null,
  description: null,
  startsAt: "2026-12-12T13:00:00.000Z",
  endsAt: "2026-12-12T18:00:00.000Z",
  performer: null,
  sale,
};

describe("seatPrice", () => {
  const early = { ...sale, earlyBirdPrice: "250.00" };

  it("charges the early-bird price while its window is open", () => {
    expect(seatPrice({ ...early, earlyBirdUntil: "2026-12-11T17:00:00.000Z" }, NOW)).toEqual({
      unit: "250.00",
      note: "Early bird ถึง ส. 12 ธ.ค. (ปกติ ฿300.00)",
    });
  });

  it("charges the price once the window has passed, or without one", () => {
    expect(seatPrice({ ...early, earlyBirdUntil: "2026-12-10T12:56:00.000Z" }, NOW)).toEqual({
      unit: "300.00",
      note: "ต่อใบ · Early bird ฿250.00 หมดแล้ว",
    });
    expect(seatPrice(sale, NOW)).toEqual({ unit: "300.00", note: "ต่อใบ" });
  });
});

describe("buyView", () => {
  const started = { ...event, startsAt: "2026-12-10T12:00:00.000Z" };
  const full = { ...event, sale: { ...sale, available: 0 } };

  it.each([
    ["on sale", event, false, "form"],
    ["unknown id", undefined, true, "not_found"],
    ["not on sale", { ...event, sale: null }, true, "not_found"],
    ["started", started, false, "not_found"],
    ["sold out", full, false, "sold_out"],
    ["a kept hold after the start", started, true, "pay"],
    ["a kept hold on the last seats", full, true, "pay"],
  ] as const)("%s", (_case, shown, hasHold, view) => {
    expect(buyView(shown, hasHold, NOW)).toBe(view);
  });
});

it("writes the event lines in Bangkok time with the Buddhist year", () => {
  expect(eventStartLine(event.startsAt)).toBe("ส. 12 ธ.ค. 2569 · 20:00");
  expect(eventWhenLine(event, "THE LOFT BAR")).toBe("ส. 12 ธ.ค. 2569 · 20:00–01:00 · THE LOFT BAR");
  expect(eventWhenLine(event, null)).toBe("ส. 12 ธ.ค. 2569 · 20:00–01:00");
});

describe("checkBuy", () => {
  const filled = { name: " บี ", phone: "081-234-5678", qty: 2, consent: true };

  it("builds the request body when every field passes", () => {
    expect(checkBuy(filled, "token")).toEqual({
      errors: null,
      body: { buyerName: "บี", buyerPhone: "081-234-5678", qty: 2, consent: true, turnstileToken: "token" },
    });
  });

  it("names every point that is wrong", () => {
    const { errors } = checkBuy({ name: "  ", phone: "123", qty: 1, consent: false }, "token");
    expect(errors).toEqual({ name: "กรุณากรอกชื่อ", phone: "เบอร์โทรไม่ถูกต้อง", consent: true });
    expect(errors && buySummary(errors)).toEqual({
      title: "ยังซื้อไม่ได้ — แก้ 3 จุด",
      body: "ใส่ชื่อ แก้เบอร์โทร และติ๊กยินยอม",
    });
  });

  it("counts a missing bot check as a point", () => {
    const { errors } = checkBuy(filled, null);
    expect(errors && buySummary(errors)).toEqual({ title: "ยังซื้อไม่ได้ — แก้ 1 จุด", body: "ติ๊กยืนยันว่าไม่ใช่บอท" });
  });
});
