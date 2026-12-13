import { describe, expect, it } from "vitest";
import { reservationSeed } from "@/mocks/reservations";
import { floorBooking } from "./floor";

const now = Date.parse("2026-12-10T19:56:00+07:00");
const seat = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const rows = reservationSeed();

describe("floorBooking (P-9) at 19:56, show-before 60", () => {
  it("lines and warnings per AC 16", () => {
    expect(floorBooking(rows, seat(2), now, 60)).toEqual({ line: "จอง 20:00 · คุณบี 6 คน (รวม T3)", warning: "soon" });
    expect(floorBooking(rows, seat(3), now, 60)).toEqual({ line: "จอง 20:00 · คุณบี 6 คน (รวม T2)", warning: "soon" });
    expect(floorBooking(rows, seat(7), now, 60)).toEqual({ line: "จอง 19:00 · คุณเอฟ · ปล่อย 19:45", warning: "late" });
    expect(floorBooking(rows, seat(5), now, 60)).toEqual({ line: "จอง 19:30 · คุณเอ 4 คน", warning: null });
    expect(floorBooking(rows, seat(13), now, 60)).toEqual({ line: "จอง 20:30 · คุณซี 2 คน (รวม C4)", warning: null });
  });

  it("nothing outside the window, for arrived or cancelled rows", () => {
    expect(floorBooking(rows, seat(11), now, 60)).toBeNull(); // C1, 21:00
    expect(floorBooking(rows, seat(1), now, 60)).toBeNull(); // T1, arrived
    expect(floorBooking(rows, seat(4), now, 60)).toBeNull(); // T4, cancelled
    expect(floorBooking(rows, seat(11), now, 90)?.line).toBe("จอง 21:00 · คุณจี 2 คน (รวม C2)");
  });
});
