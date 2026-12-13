import { ReservationConflictDataSchema, ReservationSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { confirmReservation, confirmWholeBar, declineReservation, getReservations } from "@/lib/api/reservations";
import { reservationId, reservationSeed, reservationsMockControls, type ReservationsControl } from "./reservations";

const T6 = "a0000000-0000-4000-8000-000000000006";
const D = reservationId(7);
const H = reservationId(8);

function preset(...controls: ReservationsControl[]) {
  sessionStorage.setItem("pos-mock-reservations", JSON.stringify([{ kind: "layout", layout: "bookings" }, ...controls]));
}

async function refusal(call: Promise<unknown>): Promise<ApiError> {
  const error = await call.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error("expected an ApiError");
  return error;
}

describe("reservations mocks (BRIEF-116 §6)", () => {
  it("every fixture matches the contract", () => {
    for (const row of reservationSeed(true, true)) expect(ReservationSchema.safeParse(row).success).toBe(true);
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

  it("w5 adds rows 13–16 on other days only, so today's counts stay", () => {
    const added = reservationSeed(false, true).slice(reservationSeed().length);
    expect(added.map((row) => [row.id, row.guestName])).toEqual([
      [reservationId(13), "คุณพี"],
      [reservationId(14), "คุณคิว"],
      [reservationId(15), "คุณยู"],
      [reservationId(16), "คุณวี"],
    ]);
    expect(added.every((row) => !row.startsAt.startsWith("2026-12-10"))).toBe(true);
  });
});

describe("reservations mocks — confirm / decline (BRIEF-129 P-9)", () => {
  it("a seat confirm books the request with its seats and a pending deposit; 0.00 keeps none", async () => {
    preset();
    const saved = await confirmReservation(D, { tableSeatIds: [T6], releaseAt: "2026-12-10T22:30:00+07:00", depositAmount: "600.00" });
    expect(saved).toMatchObject({ status: "booked", seats: [{ id: T6, label: "T6" }], depositAmount: "600.00", depositStatus: "pending" });
    const again = await refusal(confirmReservation(D, { tableSeatIds: [T6], releaseAt: null, depositAmount: "0.00" }));
    expect([again.status, again.code, again.data]).toEqual([409, "RESERVATION_NOT_OPEN", { reason: "not_pending" }]);
  });

  it("seat confirm refusals: release at the start, a booked whole-bar night, a whole-bar row", async () => {
    preset({ kind: "w5" });
    const early = await refusal(confirmReservation(D, { tableSeatIds: [T6], releaseAt: "2026-12-10T21:00:00+07:00", depositAmount: "0.00" }));
    expect([early.status, early.message]).toEqual([400, "เวลาปล่อยโต๊ะต้องหลังเวลาจอง"]);
    const night = await refusal(confirmReservation(reservationId(15), { tableSeatIds: [T6], releaseAt: null, depositAmount: "0.00" }));
    expect([night.code, night.data]).toEqual(["RESERVATION_CONFLICT", null]);
    const wholeBar = await refusal(confirmReservation(H, { tableSeatIds: [T6], releaseAt: null, depositAmount: "0.00" }));
    expect(wholeBar.code).toBe("INVALID_STATE_TRANSITION");
  });

  it("refuseConfirmRelease answers 400 once", async () => {
    preset({ kind: "refuseConfirmRelease" });
    const body = { tableSeatIds: [T6], releaseAt: null, depositAmount: "0.00" };
    const refused = await refusal(confirmReservation(D, body));
    expect(refused.message).toBe("ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง");
    expect((await confirmReservation(D, body)).status).toBe("booked");
  });

  it("decline: requested → declined; anything else → not_pending; requestTakenElsewhere books it on T6", async () => {
    preset();
    expect((await declineReservation(H)).status).toBe("declined");
    expect((await refusal(declineReservation(H))).code).toBe("RESERVATION_NOT_OPEN");
    reservationsMockControls.control({ kind: "requestTakenElsewhere", id: D });
    expect((await refusal(declineReservation(D))).code).toBe("RESERVATION_NOT_OPEN");
    const [row] = (await getReservations("2026-12-10T06:00:00+07:00", "2026-12-11T06:00:00+07:00")).filter((entry) => entry.id === D);
    expect(row).toMatchObject({ status: "booked", seats: [{ label: "T6" }], releaseAt: "2026-12-10T15:30:00.000Z", depositStatus: null });
  });

  it("whole-bar confirm: the night's bookings in the way, then success with fee and deposit pending", async () => {
    preset({ kind: "w5" });
    const blocked = await refusal(confirmWholeBar(H, { feeAmount: "5000.00", depositAmount: "3000.00" }));
    expect(blocked.code).toBe("RESERVATION_CONFLICT");
    expect(ReservationConflictDataSchema.parse(blocked.data).overlapping.map((entry) => [entry.guestName, entry.seats])).toEqual([
      ["คุณพี", ["T4"]],
      ["คุณคิว", ["C1", "C2"]],
    ]);
    const night = await refusal(confirmWholeBar(reservationId(16), { feeAmount: "0.00", depositAmount: "0.00" }));
    expect(ReservationConflictDataSchema.parse(night.data).overlapping).toEqual([
      { id: reservationId(10), guestName: "คุณเจ", startsAt: "2026-12-19T12:00:00.000Z", seats: [] },
    ]);
    expect((await refusal(confirmWholeBar(D, { feeAmount: "0.00", depositAmount: "0.00" }))).status).toBe(404);
  });

  it("whole-bar confirm: ticketedOn2612 → no overlaps; overlapLate creates คุณพี at the first confirm", async () => {
    preset({ kind: "ticketedOn2612" });
    const ticketed = await refusal(confirmWholeBar(H, { feeAmount: "5000.00", depositAmount: "3000.00" }));
    expect(ReservationConflictDataSchema.parse(ticketed.data).overlapping).toEqual([]);

    sessionStorage.setItem("pos-mock-reservations", JSON.stringify([{ kind: "overlapLate" }]));
    const late = await refusal(confirmWholeBar(H, { feeAmount: "5000.00", depositAmount: "3000.00" }));
    expect(ReservationConflictDataSchema.parse(late.data).overlapping.map((entry) => entry.guestName)).toEqual(["คุณพี"]);
  });

  it("whole-bar confirm with a free night books it, fee and deposit pending; 0.00 leaves none", async () => {
    preset();
    const saved = await confirmWholeBar(H, { feeAmount: "5000.00", depositAmount: "0.00" });
    expect(saved).toMatchObject({ status: "booked", feeAmount: "5000.00", feeStatus: "pending", depositAmount: null, depositStatus: null });
  });
});
