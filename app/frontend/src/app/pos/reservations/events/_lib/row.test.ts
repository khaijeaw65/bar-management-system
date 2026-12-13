import type { Event } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { eventSeed } from "@/mocks/events";
import { canReport, canTicketReport, subLine } from "./row";

const NOW = Date.parse("2026-12-10T22:00:00+07:00");
const published: Event = { ...eventSeed()[0]!, status: "published", startsAt: "2026-12-04T14:00:00.000Z" };

describe("canReport (BRIEF-115 P-1)", () => {
  it("is true for a published event that has started, running or ended", () => {
    expect(canReport(published, NOW)).toBe(true);
    expect(canReport({ ...published, startsAt: new Date(NOW).toISOString() }, NOW)).toBe(true);
  });

  it("is true for a started private event", () => {
    expect(canReport({ ...published, kind: "private" }, NOW)).toBe(true);
  });

  it("is false before the start", () => {
    expect(canReport({ ...published, startsAt: new Date(NOW + 1000).toISOString() }, NOW)).toBe(false);
  });

  it("is false for a draft or a cancelled event", () => {
    expect(canReport({ ...published, status: "draft" }, NOW)).toBe(false);
    expect(canReport({ ...published, status: "cancelled" }, NOW)).toBe(false);
  });
});

describe("subLine ticket part (BRIEF-145 P-5)", () => {
  const ticketed: Event = { ...published, kind: "ticketed", posterKey: null, performerFee: null, ticketPrice: "300.00", capacity: 80, ticketsSold: 68 };

  it("comes first, money with two decimals", () => {
    expect(subLine(ticketed)).toBe("ตั๋ว ฿300.00 · ขายแล้ว 68 / 80 · ไม่มีโปสเตอร์ — ใช้สีหมวด");
    expect(subLine({ ...ticketed, posterKey: "events/x/poster.jpg", ticketPrice: "1250.5" })).toBe("ตั๋ว ฿1,250.50 · ขายแล้ว 68 / 80");
  });

  it("is left out without a price or seats, and for an open event", () => {
    expect(subLine({ ...ticketed, ticketPrice: null })).toBe("ไม่มีโปสเตอร์ — ใช้สีหมวด");
    expect(subLine({ ...ticketed, capacity: null })).toBe("ไม่มีโปสเตอร์ — ใช้สีหมวด");
    expect(subLine({ ...ticketed, kind: "open" })).toBe("ไม่มีโปสเตอร์ — ใช้สีหมวด");
  });
});

describe("canTicketReport (BRIEF-147 P-8)", () => {
  it("is true for a published ticketed event, before or after its start", () => {
    expect(canTicketReport({ ...published, kind: "ticketed" })).toBe(true);
    expect(canTicketReport({ ...published, kind: "ticketed", startsAt: "2027-01-01T13:00:00.000Z" })).toBe(true);
  });

  it("is false for another kind, a draft or a cancelled event", () => {
    expect(canTicketReport({ ...published, kind: "open" })).toBe(false);
    expect(canTicketReport({ ...published, kind: "private" })).toBe(false);
    expect(canTicketReport({ ...published, kind: "ticketed", status: "draft" })).toBe(false);
    expect(canTicketReport({ ...published, kind: "ticketed", status: "cancelled" })).toBe(false);
  });
});
