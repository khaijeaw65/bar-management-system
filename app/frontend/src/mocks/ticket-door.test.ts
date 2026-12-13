import {
  TicketCheckInResultSchema,
  TicketReportSchema,
  TicketSearchListSchema,
  TicketUsedDataSchema,
  TicketWrongEventDataSchema,
} from "@bar/contracts";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { checkInTicket, getDoorSummary, getTicketReport, searchTickets } from "@/lib/api/ticket-door";
import { publicEventId } from "./public-site";
import { resetTicketDoor, ticketReportFixture, type TicketDoorControls } from "./ticket-door";

// BRIEF-147 P-10.
const EVENT = publicEventId(2);
const REPORT_EVENT = "e1000000-0000-4000-8000-000000000002";

function preset(controls: TicketDoorControls) {
  sessionStorage.setItem("mock-ticket-door", JSON.stringify(controls));
}

async function refusal(call: Promise<unknown>): Promise<ApiError> {
  const reason: unknown = await call.then(
    () => null,
    (error: unknown) => error,
  );
  if (!(reason instanceof ApiError)) throw new Error("expected an ApiError");
  return reason;
}

afterEach(() => resetTicketDoor());

describe("door mock", () => {
  it("checks a ticket in once, offers the buyer's other code and counts it", async () => {
    expect(await getDoorSummary(EVENT)).toEqual({ sold: 80, checkedIn: 72 });
    const first = await checkInTicket({ eventId: EVENT, code: "K7Q2MD" });
    expect(TicketCheckInResultSchema.parse(first)).toMatchObject({ position: 1, holdQty: 2, otherUnused: ["K7Q2ME"] });
    expect(await getDoorSummary(EVENT)).toEqual({ sold: 80, checkedIn: 73 });

    const again = await refusal(checkInTicket({ eventId: EVENT, code: "K7Q2MD" }));
    expect(again.code).toBe("TICKET_USED");
    expect(TicketUsedDataSchema.parse(again.data)).toEqual({ checkedInAt: "2026-12-12T13:14:00.000Z", checkedInByName: "แนน" });
  });

  it("names the other event, and answers not found for an unknown code", async () => {
    const wrong = await refusal(checkInTicket({ eventId: EVENT, code: "P4X9TA" }));
    expect(wrong.code).toBe("TICKET_WRONG_EVENT");
    expect(TicketWrongEventDataSchema.parse(wrong.data).eventTitle).toBe("Vinyl Night vol.2");
    expect((await refusal(checkInTicket({ eventId: EVENT, code: "K7Q2NX" }))).code).toBe("TICKET_NOT_FOUND");
  });

  it("searches by name and by the last 4 digits, showing who is already in", async () => {
    await checkInTicket({ eventId: EVENT, code: "K7Q2MD" });
    const byName = TicketSearchListSchema.parse(await searchTickets(EVENT, "บี"));
    expect(byName.map((row) => [row.shortCode, row.checkedInAt !== null])).toEqual([
      ["K7Q2MD", true],
      ["K7Q2ME", false],
      ["M2R8TC", false],
    ]);
    expect((await searchTickets(EVENT, "0917")).map((row) => row.shortCode)).toEqual(["M2R8TC"]);
    expect(await searchTickets(EVENT, "ปิยะ")).toEqual([]);
  });
});

describe("report mock", () => {
  it("serves a contract-shaped report for the ticketed event only", async () => {
    expect(TicketReportSchema.parse(ticketReportFixture)).toEqual(ticketReportFixture);
    expect(await getTicketReport(REPORT_EVENT)).toEqual(ticketReportFixture);
    expect((await refusal(getTicketReport(EVENT))).status).toBe(404);
  });

  it("serves the before-the-event and no-sales variants", async () => {
    preset({ reportBefore: true });
    expect(await getTicketReport(REPORT_EVENT)).toMatchObject({ sold: 80, checkedIn: 0, notArrived: 80 });
    preset({ reportEmpty: true });
    expect(TicketReportSchema.parse(await getTicketReport(REPORT_EVENT))).toMatchObject({ sold: 0, buyers: [], revenueByPrice: [] });
  });
});
