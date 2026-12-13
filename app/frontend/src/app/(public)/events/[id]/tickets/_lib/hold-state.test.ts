import type { TicketHold } from "@bar/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { countdown } from "./countdown";
import { dropHold, readHold, saveHold } from "./hold-storage";

const NOW = Date.parse("2026-12-10T12:56:00Z");
const EVENT = "e1500000-0000-4000-8000-000000000002";
const after = (ms: number) => new Date(NOW + ms).toISOString();

const hold: TicketHold = {
  id: "7e570000-0000-4000-8000-000000000001",
  eventId: EVENT,
  qty: 2,
  unitPrice: "300.00",
  amount: "600.00",
  qrPayload: "000201",
  expiresAt: after(15 * 60_000),
  status: "held",
};

describe("countdown", () => {
  it.each([
    [15 * 60_000, "open", "ถือที่ เหลือ 15:00"],
    [120_000, "open", "ถือที่ เหลือ 02:00"],
    [119_999, "near", "เหลือ 02:00"],
    [65_000, "near", "เหลือ 01:05"],
    [1, "near", "เหลือ 00:01"],
    [0, "expired", "หมดเวลาถือที่"],
    [-5_000, "expired", "หมดเวลาถือที่"],
  ])("%i ms left", (left, phase, label) => {
    expect(countdown(after(left), NOW)).toEqual({ phase, label });
  });
});

describe("hold storage", () => {
  beforeEach(() => sessionStorage.clear());

  it("keeps a hold until it is dropped", () => {
    saveHold(hold);
    expect(readHold(EVENT, NOW)).toEqual(hold);
    dropHold(EVENT);
    expect(readHold(EVENT, NOW)).toBeNull();
  });

  it("keeps an expired hold for 24 h (a late slip), then removes it", () => {
    saveHold(hold);
    const expired = Date.parse(hold.expiresAt);
    expect(readHold(EVENT, expired + 86_400_000)).toEqual(hold);
    expect(readHold(EVENT, expired + 86_400_001)).toBeNull();
    expect(sessionStorage.getItem(`ticket-hold:${EVENT}`)).toBeNull();
  });

  it.each(["{not json", JSON.stringify({ id: "x" })])("reads %s as no hold", (raw) => {
    sessionStorage.setItem(`ticket-hold:${EVENT}`, raw);
    expect(readHold(EVENT, NOW)).toBeNull();
  });
});
