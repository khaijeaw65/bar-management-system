import { CapacityBelowSoldDataSchema, EventCategorySchema, EventReportSchema, EventSchema, type Event, type EventWrite } from "@bar/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { createEvent, updateEvent } from "@/lib/api/events";
import { categorySeed, eventSeed, reportSeed, resetEvents } from "./events";

describe("events mocks (BRIEF-111 §6)", () => {
  it("every fixture matches the contract", () => {
    for (const event of eventSeed()) expect(EventSchema.safeParse(event).success).toBe(true);
    for (const category of categorySeed()) expect(EventCategorySchema.safeParse(category).success).toBe(true);
  });

  it("every report fixture matches the contract (BRIEF-115 §6)", () => {
    expect(reportSeed()).toHaveLength(6);
    for (const report of reportSeed()) expect(EventReportSchema.safeParse(report).success).toBe(true);
  });
});

describe("events mocks — ticket sale (BRIEF-145 P-6)", () => {
  const seeded = (title: string): Event => {
    const found = eventSeed().find((event) => event.title === title);
    if (!found) throw new Error(`no fixture ${title}`);
    return found;
  };
  const writeOf = (event: Event): EventWrite => ({
    kind: event.kind === "open" ? "open" : "ticketed",
    categoryId: event.categoryId,
    title: event.title,
    posterKey: event.posterKey,
    description: event.description,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    performer: event.performer,
    performerFee: event.performerFee,
  });
  const vinyl3 = () => seeded("Vinyl Night vol.3");

  beforeEach(() => resetEvents());

  it("seeds Vinyl Night vol.3 on sale and every other event with none", () => {
    expect(vinyl3()).toMatchObject({
      ticketPrice: "300.00",
      earlyBirdPrice: "250.00",
      earlyBirdUntil: "2026-12-05T17:00:00.000Z",
      capacity: 80,
      maxPerOrder: 6,
      maxPerPhone: 10,
      ticketsSold: 68,
      ticketsHeld: 4,
    });
    for (const event of eventSeed().filter((entry) => entry.title !== "Vinyl Night vol.3")) {
      expect(event).toMatchObject({ ticketPrice: null, capacity: null, maxPerOrder: 6, maxPerPhone: 10, ticketsSold: 0, ticketsHeld: 0 });
    }
  });

  it("refuses seats below sold + held with the API's message and data", async () => {
    const refused = await updateEvent(vinyl3().id, { ...writeOf(vinyl3()), capacity: 60 }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ApiError);
    if (!(refused instanceof ApiError)) return;
    expect(refused.code).toBe("VALIDATION_ERROR");
    expect(refused.message).toBe("ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)");
    expect(CapacityBelowSoldDataSchema.parse(refused.data)).toEqual({ field: "capacity", minimum: 72, sold: 68, held: 4 });
    expect(await updateEvent(vinyl3().id, { ...writeOf(vinyl3()), capacity: 72 })).toMatchObject({ capacity: 72 });
  });

  it("keeps absent sale keys on PATCH and stores the ones sent", async () => {
    expect(await updateEvent(vinyl3().id, writeOf(vinyl3()))).toMatchObject({ ticketPrice: "300.00", capacity: 80 });
    expect(await updateEvent(vinyl3().id, { ...writeOf(vinyl3()), ticketPrice: "350.00", maxPerOrder: 4 })).toMatchObject({
      ticketPrice: "350.00",
      maxPerOrder: 4,
      capacity: 80,
    });
  });

  it("an open event keeps no price, early bird or seats; caps stay", async () => {
    const draft = seeded("Vinyl Night vol.4");
    // Off the whole-bar night (19 ธ.ค.), where a ticketed event is refused.
    const body = { ...writeOf(draft), startsAt: "2026-12-18T20:00:00+07:00", endsAt: "2026-12-19T01:00:00+07:00" };
    await updateEvent(draft.id, { ...body, ticketPrice: "300.00", capacity: 50, maxPerOrder: 3 });
    expect(await updateEvent(draft.id, { ...body, kind: "open" })).toMatchObject({
      ticketPrice: null,
      earlyBirdPrice: null,
      earlyBirdUntil: null,
      capacity: null,
      maxPerOrder: 3,
    });
  });

  it("POST stores the sale keys sent, as instants", async () => {
    const body: EventWrite = {
      ...writeOf(seeded("Vinyl Night vol.4")),
      title: "Vinyl Night vol.5",
      startsAt: "2026-12-18T20:00:00+07:00",
      endsAt: "2026-12-19T01:00:00+07:00",
      posterKey: null,
      ticketPrice: "300.00",
      earlyBirdPrice: "250.00",
      earlyBirdUntil: "2026-12-15T00:00:00+07:00",
      capacity: 80,
    };
    expect(await createEvent(body, crypto.randomUUID())).toMatchObject({
      ticketPrice: "300.00",
      earlyBirdUntil: "2026-12-14T17:00:00.000Z",
      capacity: 80,
      maxPerOrder: 6,
      ticketsSold: 0,
    });
  });
});
