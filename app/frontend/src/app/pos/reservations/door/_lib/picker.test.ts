import type { PublicEvent } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { publicEventsFixture } from "@/mocks/public-site";
import { doorEvents, eventLabel, isRunning, pickEvent } from "./picker";

// BRIEF-147 P-3.
const base = publicEventsFixture[1]!;
const event = (id: string, startsAt: string, endsAt: string): PublicEvent => ({ ...base, id, startsAt, endsAt });
const earlier = event("a", "2026-12-12T13:00:00.000Z", "2026-12-12T18:00:00.000Z");
const later = event("b", "2026-12-19T13:00:00.000Z", "2026-12-19T18:00:00.000Z");
const at = (iso: string) => Date.parse(iso);

describe("door picker", () => {
  it("lists ticketed events only, earliest first", () => {
    const open = publicEventsFixture[0]!;
    expect(doorEvents([later, open, earlier]).map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("opens on the running event, else the next to start", () => {
    expect(pickEvent([earlier, later], null, at("2026-12-12T13:00:00Z"))?.id).toBe("a");
    expect(pickEvent([earlier, later], null, at("2026-12-12T18:00:00Z"))?.id).toBe("b");
    expect(pickEvent([earlier, later], null, at("2026-12-01T00:00:00Z"))?.id).toBe("a");
  });

  it("keeps the asked-for event, and falls back to the default for an unknown id", () => {
    const now = at("2026-12-12T13:30:00Z");
    expect(pickEvent([earlier, later], "b", now)?.id).toBe("b");
    expect(pickEvent([earlier, later], "nope", now)?.id).toBe("a");
    expect(pickEvent([], null, now)).toBeUndefined();
  });

  it("labels the event with its night, and knows when it is on", () => {
    expect(eventLabel(earlier)).toBe("Vinyl Night vol.3 · ส. 12 ธ.ค.");
    expect(isRunning(earlier, at("2026-12-12T17:59:59Z"))).toBe(true);
    expect(isRunning(earlier, at("2026-12-12T18:00:00Z"))).toBe(false);
  });
});
