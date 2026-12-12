import { ReservationSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { reservationSeed } from "./reservations";

describe("reservations mocks (BRIEF-116 §6)", () => {
  it("every fixture matches the contract", () => {
    for (const row of reservationSeed(true)) expect(ReservationSchema.safeParse(row).success).toBe(true);
  });

  it("today's business day holds the §6 chip counts", () => {
    const from = Date.parse("2026-12-10T06:00:00+07:00");
    const to = Date.parse("2026-12-11T06:00:00+07:00");
    const today = reservationSeed().filter((row) => Date.parse(row.startsAt) >= from && Date.parse(row.startsAt) < to);
    const listed = today.filter((row) => ["requested", "booked", "arrived"].includes(row.status));
    expect(listed).toHaveLength(7);
    expect(listed.filter((row) => row.status === "booked")).toHaveLength(5);
    expect(listed.filter((row) => row.status === "requested")).toHaveLength(1);
    expect(listed.filter((row) => row.status === "arrived")).toHaveLength(1);
  });
});
