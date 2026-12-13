import type { TableSummary } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { reservationSeed } from "@/mocks/reservations";
import { busySeatIds, editBookingValues, newBookingValues, toBody, type BookingValues } from "./form";

const now = Date.parse("2026-12-10T19:56:00+07:00");
const seat = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const rows = reservationSeed();

const filled = (patch: Partial<BookingValues> = {}): BookingValues => ({
  ...newBookingValues(now),
  guestName: "คุณเค",
  headcount: "4",
  start: "21:00",
  release: "22:30",
  tableSeatIds: [seat(6)],
  ...patch,
});

describe("booking form (P-4)", () => {
  it("defaults: today, the next half hour, release + 90 min, two guests", () => {
    expect(newBookingValues(now)).toMatchObject({ date: "2026-12-10", start: "20:00", release: "21:30", headcount: "2", tableSeatIds: [] });
  });

  it("builds the whole-form body with +07:00 instants; blanks become null", () => {
    expect(toBody(filled())).toEqual({
      body: {
        tableSeatIds: [seat(6)],
        startsAt: "2026-12-10T21:00:00+07:00",
        releaseAt: "2026-12-10T22:30:00+07:00",
        guestName: "คุณเค",
        guestPhone: null,
        headcount: 4,
        note: null,
      },
    });
  });

  it("an earlier release clock is the next day; an empty release is none", () => {
    expect(toBody(filled({ start: "23:00", release: "01:00" }))).toMatchObject({ body: { releaseAt: "2026-12-11T01:00:00+07:00" } });
    expect(toBody(filled({ release: null }))).toMatchObject({ body: { releaseAt: null } });
  });

  it("returns the contract messages per field", () => {
    expect(toBody(filled({ guestName: " ", headcount: "0", tableSeatIds: [], release: "21:00" }))).toEqual({
      errors: {
        guestName: "กรุณากรอกชื่อลูกค้า",
        headcount: "จำนวนคนต้องอย่างน้อย 1",
        tableSeatIds: "กรุณาเลือกโต๊ะอย่างน้อย 1 โต๊ะ",
        release: "เวลาปล่อยโต๊ะต้องหลังเวลาจอง",
      },
    });
    expect(toBody(filled({ start: null }))).toEqual({ errors: { start: "ใส่เวลา" } });
  });

  it("edit keeps the note and phone", () => {
    const a = rows.find((row) => row.guestName === "คุณเอ");
    if (!a) throw new Error("fixture");
    expect(editBookingValues(a)).toMatchObject({ start: "19:30", release: "21:00", note: "ขอโต๊ะริมหน้าต่าง", guestPhone: "081-111-2222", tableSeatIds: [seat(5)] });
  });

  it("busy seats: a live visit, or another booked row overlapping (edit excludes itself)", () => {
    const visit = { id: seat(99), state: "active", openedAt: "2026-12-10T11:30:00.000Z", guestLabel: "คุณอี", total: "0.00", itemCount: 1, staffCalled: false, paymentPending: false } as const;
    const tables: TableSummary[] = [1, 5, 6].map((n) => ({ id: seat(n), label: `T${n}`, kind: "table", sortOrder: n, staffCall: null, currentVisit: n === 1 ? visit : null }));
    const values = newBookingValues(now); // 20:00 → 21:30
    expect([...busySeatIds(tables, rows, values, null)].sort()).toEqual(
      [seat(1), seat(2), seat(3), seat(5), seat(11), seat(12), seat(13), seat(14)].sort(),
    );
    const a = rows.find((row) => row.guestName === "คุณเอ");
    expect(busySeatIds(tables, rows, values, a?.id ?? null).has(seat(5))).toBe(false);
  });
});
