import { describe, expect, it } from "vitest";
import { formatDay, formatWhen, joinRange, splitRange } from "./when";

describe("event date and times (P-4)", () => {
  it("an end after the start stays on the same day", () => {
    expect(joinRange({ date: "2026-12-25", start: "19:00", end: "23:00" })).toEqual({
      startsAt: "2026-12-25T19:00:00+07:00",
      endsAt: "2026-12-25T23:00:00+07:00",
    });
  });

  it("an end before the start is the next day, across a year end", () => {
    expect(joinRange({ date: "2026-12-31", start: "21:00", end: "00:30" })).toEqual({
      startsAt: "2026-12-31T21:00:00+07:00",
      endsAt: "2027-01-01T00:30:00+07:00",
    });
  });

  it("splits stored instants back into the Bangkok date and clock times", () => {
    expect(splitRange("2026-12-15T19:45:00.000Z", "2026-12-15T22:00:00.000Z")).toEqual({
      date: "2026-12-16",
      start: "02:45",
      end: "05:00",
    });
  });

  it("formats the row's day and start", () => {
    expect(formatWhen("2026-12-10T14:00:00.000Z")).toBe("พฤ. 10 ธ.ค. 21:00");
    expect(formatWhen("2026-11-29T14:00:00.000Z")).toBe("อา. 29 พ.ย. 21:00");
  });
});

describe("formatDay (BRIEF-115 P-2)", () => {
  it("names the Bangkok day of the instant", () => {
    expect(formatDay("2026-12-04T14:00:00.000Z")).toBe("ศ. 4 ธ.ค.");
    expect(formatDay("2026-12-09T18:30:00.000Z")).toBe("พฤ. 10 ธ.ค.");
  });
});
