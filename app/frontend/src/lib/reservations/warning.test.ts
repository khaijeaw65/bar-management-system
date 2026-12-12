import type { Reservation } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { reservationSeed } from "@/mocks/reservations";
import { changedRows, seatLabels, warnedRows, warningMap, warningOf, warningTitle } from "./warning";

const at = (local: string) => Date.parse(`2026-12-10T${local}:00+07:00`);
const seed = reservationSeed();
const guest = (name: string): Reservation => {
  const found = seed.find((row) => row.guestName === name);
  if (!found) throw new Error(name);
  return found;
};

describe("warningOf (P-7)", () => {
  it("at 19:56: เอฟ late, บี soon, the rest none", () => {
    const now = at("19:56");
    expect(warningOf(guest("คุณเอฟ"), now)).toBe("late");
    expect(warningOf(guest("คุณบี"), now)).toBe("soon");
    for (const name of ["คุณอี", "คุณเอ", "คุณซี", "คุณจี", "คุณดี", "คุณไอ"]) expect(warningOf(guest(name), now)).toBeNull();
  });

  it("soon covers [start − 5 min, start) and [release − 5 min, release); late from the release on", () => {
    const row = guest("คุณเอ"); // 19:30 → 21:00
    expect(warningOf(row, at("19:24"))).toBeNull();
    expect(warningOf(row, at("19:25"))).toBe("soon");
    expect(warningOf(row, at("19:30"))).toBeNull();
    expect(warningOf(row, at("20:55"))).toBe("soon");
    expect(warningOf(row, at("21:00"))).toBe("late");
  });

  it("no release → never late; only booked rows warn", () => {
    const open = { ...guest("คุณเอ"), releaseAt: null };
    expect(warningOf(open, at("23:59"))).toBeNull();
    expect(warningOf({ ...guest("คุณเอฟ"), status: "arrived" }, at("19:56"))).toBeNull();
  });
});

describe("ordering and changes (P-7, P-8)", () => {
  it("warned rows: late first, then soon", () => {
    expect(warnedRows(seed, at("19:56")).map((row) => row.guestName)).toEqual(["คุณเอฟ", "คุณบี"]);
  });

  it("the first evaluation counts every warned row; later ones only rows that changed", () => {
    expect(changedRows(seed, new Map(), at("19:56")).map((row) => row.guestName)).toEqual(["คุณเอฟ", "คุณบี"]);
    const previous = warningMap(seed, at("19:56"));
    expect(changedRows(seed, previous, at("19:57"))).toEqual([]);
    expect(changedRows(seed, previous, at("20:25")).map((row) => row.guestName)).toEqual(["คุณซี"]);
  });

  it("three rows entering together sort by start then id", () => {
    const rows = reservationSeed(true);
    const previous = warningMap(rows, at("19:56"));
    expect(changedRows(rows, previous, at("20:25")).map((row) => row.guestName)).toEqual(["คุณซี", "คุณแอล", "คุณเอ็ม"]);
  });

  it("seat labels as the API gives them; Toast titles", () => {
    expect(seatLabels(guest("คุณบี"))).toBe("T2 + T3");
    expect(warningTitle(guest("คุณเอฟ"), "late")).toBe("เลยเวลาปล่อย · T7 คุณเอฟ");
    expect(warningTitle(guest("คุณซี"), "soon")).toBe("อีก 5 นาที · C3 + C4 คุณซี");
    expect(warningTitle(guest("คุณเจ"), "soon")).toBe("อีก 5 นาที · เหมาร้าน คุณเจ");
  });
});
