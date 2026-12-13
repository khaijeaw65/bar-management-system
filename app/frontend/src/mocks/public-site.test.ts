import {
  PublicETicketSchema,
  PublicEventListSchema,
  PublicVenueSchema,
  type CreateTicketHold,
  type ReservationRequestWrite,
} from "@bar/contracts";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  createTicketHold,
  getETicket,
  getPublicEvents,
  getPublicVenue,
  getWholeBarAvailability,
  sendReservationRequest,
  sendTicketSlip,
} from "@/lib/api/public";
import {
  MOCK_E_TICKET_TOKEN,
  publicETicketFixture,
  publicEventId,
  publicEventsFixture,
  publicVenueFixture,
  type PublicSiteControls,
} from "./public-site";

// BRIEF-150 P-10. Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok.
vi.useFakeTimers({ now: new Date("2026-12-10T12:56:00Z"), toFake: ["Date"] });

function preset(controls: PublicSiteControls) {
  sessionStorage.setItem("mock-public-site", JSON.stringify(controls));
}

async function refusal(call: Promise<unknown>): Promise<ApiError> {
  const reason: unknown = await call.then(
    () => null,
    (error: unknown) => error,
  );
  if (!(reason instanceof ApiError)) throw new Error("expected an ApiError");
  return reason;
}

const seats: ReservationRequestWrite = {
  scope: "seats",
  startsAt: "2026-12-12T20:30:00+07:00",
  guestName: "คุณบี",
  guestPhone: "0812344421",
  headcount: 6,
  note: null,
  consent: true,
  turnstileToken: "token",
};

describe("fixtures", () => {
  it("match the public contracts", () => {
    expect(PublicVenueSchema.parse(publicVenueFixture)).toEqual(publicVenueFixture);
    expect(PublicEventListSchema.parse(publicEventsFixture)).toEqual(publicEventsFixture);
  });
});

describe("reads", () => {
  it("serve the venue and the events, and an empty list with noEvents", async () => {
    await expect(getPublicVenue()).resolves.toEqual(publicVenueFixture);
    await expect(getPublicEvents()).resolves.toHaveLength(3);
    preset({ noEvents: true });
    await expect(getPublicEvents()).resolves.toEqual([]);
  });

  it("noHours, noHoursNull and mixedCaseName change the venue and keep it on contract", async () => {
    preset({ noHours: true });
    const week = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
    await expect(getPublicVenue()).resolves.toMatchObject({
      hours: Object.fromEntries(week.map((weekday) => [weekday, { closed: true }])),
    });
    preset({ noHoursNull: true });
    await expect(getPublicVenue()).resolves.toMatchObject({ hours: null, name: "THE LOFT BAR" });
    preset({ mixedCaseName: true });
    await expect(getPublicVenue()).resolves.toMatchObject({ name: "The Loft Bar", hours: publicVenueFixture.hours });
  });

  it("venueDown and eventsDown answer 503 until cleared", async () => {
    preset({ venueDown: true, eventsDown: true });
    expect((await refusal(getPublicVenue())).status).toBe(503);
    expect((await refusal(getPublicEvents())).status).toBe(503);
    preset({});
    await expect(getPublicVenue()).resolves.toMatchObject({ name: "THE LOFT BAR" });
  });

  it("availability: closed dates per month, none with noClosedDates, past and beyond-horizon months refused", async () => {
    await expect(getWholeBarAvailability("2026-12")).resolves.toEqual({ month: "2026-12", closedDates: ["2026-12-19"] });
    await expect(getWholeBarAvailability("2027-01")).resolves.toEqual({
      month: "2027-01",
      closedDates: ["2027-01-16", "2027-01-23"],
    });
    await expect(getWholeBarAvailability("2027-06")).resolves.toEqual({ month: "2027-06", closedDates: [] });

    const past = await refusal(getWholeBarAvailability("2026-11"));
    expect([past.status, past.message]).toEqual([400, "เดือนนี้ผ่านไปแล้ว"]);
    const beyond = await refusal(getWholeBarAvailability("2027-07"));
    expect([beyond.status, beyond.code, beyond.data]).toEqual([409, "RESERVATION_NOT_OPEN", { reason: "beyond_horizon" }]);

    preset({ noClosedDates: true });
    await expect(getWholeBarAvailability("2026-12")).resolves.toEqual({ month: "2026-12", closedDates: [] });
  });
});

describe("POST /public/reservation-requests", () => {
  it("creates a request and answers with the receipt only", async () => {
    const receipt = await sendReservationRequest(seats);
    expect(receipt).toMatchObject({ status: "requested", scope: "seats", startsAt: "2026-12-12T13:30:00.000Z" });
    expect(Object.keys(receipt).sort()).toEqual(["id", "scope", "startsAt", "status"]);
  });

  it("refuses a bad body, a past time and a seats request on a whole-bar night", async () => {
    const bad = await refusal(sendReservationRequest({ ...seats, guestPhone: "x" }));
    expect([bad.status, bad.code, bad.message]).toEqual([400, "VALIDATION_ERROR", "เบอร์โทรไม่ถูกต้อง"]);
    const past = await refusal(sendReservationRequest({ ...seats, startsAt: "2026-12-10T19:00:00+07:00" }));
    expect([past.status, past.message]).toEqual([400, "เวลาจองต้องเป็นเวลาในอนาคต"]);
    const taken = await refusal(sendReservationRequest({ ...seats, startsAt: "2026-12-19T20:00:00+07:00" }));
    expect([taken.status, taken.code]).toEqual([409, "RESERVATION_CONFLICT"]);
    await expect(
      sendReservationRequest({ ...seats, scope: "whole_bar", startsAt: "2026-12-26T19:00:00+07:00", endsAt: "2026-12-27T02:00:00+07:00" }),
    ).resolves.toMatchObject({ scope: "whole_bar" });
  });

  it("requestRefusal answers the next refusalTimes posts, then lets them through", async () => {
    preset({ requestRefusal: "BOT_CHECK_FAILED", refusalTimes: 2 });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const error = await refusal(sendReservationRequest(seats));
      expect([error.status, error.code, error.message]).toEqual([403, "BOT_CHECK_FAILED", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ ลองใหม่อีกครั้ง"]);
    }
    await expect(sendReservationRequest(seats)).resolves.toMatchObject({ status: "requested" });
    expect(sessionStorage.getItem("mock-public-site")).toBe("{}");
  });

  it.each([
    ["RATE_LIMITED", 429, 60],
    ["RESERVATION_NOT_OPEN", 409, null],
    ["RESERVATION_CONFLICT", 409, null],
    ["VALIDATION_ERROR", 400, null],
    ["INTERNAL_ERROR", 500, null],
  ] as const)("%s → %i", async (code, status, retryAfterSeconds) => {
    preset({ requestRefusal: code });
    const error = await refusal(sendReservationRequest(seats));
    expect([error.code, error.status, error.retryAfterSeconds]).toEqual([code, status, retryAfterSeconds]);
  });
});

describe("tickets (BRIEF-146 P-10)", () => {
  const buyer: CreateTicketHold = { buyerName: "บี", buyerPhone: "081-234-5678", qty: 2, consent: true, turnstileToken: "token" };
  const image = btoa(String.fromCodePoint(0xff, 0xd8, 0xff, 0xd9));

  it("holds for 15 minutes at the event price, and answers the same hold for the same key", async () => {
    const first = await createTicketHold(publicEventId(2), buyer, "key-1");
    expect(first).toMatchObject({ qty: 2, unitPrice: "300.00", amount: "600.00", status: "held" });
    expect(first.expiresAt).toBe("2026-12-10T13:11:00.000Z");
    await expect(createTicketHold(publicEventId(2), buyer, "key-1")).resolves.toEqual(first);
    await expect(createTicketHold(publicEventId(2), buyer, "key-2")).resolves.not.toMatchObject({ id: first.id });
  });

  it("refuses with holdRefusal until it is cleared, with its data and Retry-After", async () => {
    preset({ holdRefusal: { code: "HOLD_LIMIT", data: { reason: "rate", remaining: 0 }, retryAfter: 60 } });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const error = await refusal(createTicketHold(publicEventId(2), buyer, `key-r${attempt}`));
      expect([error.status, error.code, error.data, error.retryAfterSeconds]).toEqual([
        409,
        "HOLD_LIMIT",
        { reason: "rate", remaining: 0 },
        60,
      ]);
    }
    preset({});
    await expect(createTicketHold(publicEventId(2), buyer, "key-r0")).resolves.toMatchObject({ status: "held" });
  });

  it("does not sell an event without a sale", async () => {
    const error = await refusal(createTicketHold(publicEventId(1), buyer, "key-open"));
    expect([error.status, error.code]).toEqual([404, "NOT_FOUND"]);
  });

  it("answers a slip with the purchase, or with slipRefusal", async () => {
    const purchase = await sendTicketSlip("7e570000-0000-4000-8000-000000000001", { image });
    expect(purchase.eTicketToken).toBe(MOCK_E_TICKET_TOKEN);
    expect(purchase.tickets.map((ticket) => ticket.shortCode)).toEqual(["K7Q2MD", "K7Q2ME"]);

    preset({ slipRefusal: { code: "SLIP_ALREADY_USED" } });
    const error = await refusal(sendTicketSlip("7e570000-0000-4000-8000-000000000001", { image }));
    expect([error.status, error.code]).toEqual([409, "SLIP_ALREADY_USED"]);
  });

  it("serves the e-ticket of its token only", async () => {
    expect(PublicETicketSchema.parse(publicETicketFixture)).toEqual(publicETicketFixture);
    await expect(getETicket(MOCK_E_TICKET_TOKEN)).resolves.toEqual(publicETicketFixture);
    expect((await refusal(getETicket("x"))).status).toBe(404);
  });

  it("eventsFail answers 503", async () => {
    preset({ eventsFail: true });
    expect((await refusal(getPublicEvents())).status).toBe(503);
  });
});
