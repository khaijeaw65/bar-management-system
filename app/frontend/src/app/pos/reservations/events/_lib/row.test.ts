import type { Event } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { eventSeed } from "@/mocks/events";
import { canReport } from "./row";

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
