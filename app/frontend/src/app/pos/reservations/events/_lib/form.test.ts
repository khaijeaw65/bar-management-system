import { describe, expect, it } from "vitest";
import { eventSeed } from "@/mocks/events";
import { checkDraft, draftOf, emptyDraft } from "./form";

const filled = { ...emptyDraft(), title: "  Christmas Blues  ", date: "2026-12-25", start: "21:00", end: "00:30" };

describe("event form (P-4, P-5, P-9)", () => {
  it("builds the whole body: trimmed, empty → null, commas out of the fee", () => {
    expect(checkDraft({ ...filled, fee: "3,000.00", performer: "  " }).body).toEqual({
      kind: "open",
      categoryId: null,
      title: "Christmas Blues",
      posterKey: null,
      description: null,
      startsAt: "2026-12-25T21:00:00+07:00",
      endsAt: "2026-12-26T00:30:00+07:00",
      performer: null,
      performerFee: "3000.00",
    });
  });

  it("names each field in error", () => {
    expect(checkDraft({ ...filled, title: " ", end: "21:00", fee: "abc" }).errors).toEqual({
      title: "ใส่ชื่ออีเวนต์",
      end: "เวลาจบต้องหลังเวลาเริ่ม",
      fee: "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง",
    });
    expect(checkDraft({ ...emptyDraft(), title: "x" }).errors).toEqual({
      date: "ใส่วันที่",
      start: "ใส่เวลาเริ่ม",
      end: "ใส่เวลาจบ",
    });
  });

  it("uses the contract's message for a length limit", () => {
    expect(checkDraft({ ...filled, performer: "ก".repeat(201) }).errors).toEqual({ performer: "ชื่อศิลปินยาวเกิน 200 ตัวอักษร" });
  });

  it("an untouched edit sends the stored poster key and times back", () => {
    const [acoustic] = eventSeed();
    if (!acoustic) throw new Error("no fixture");
    expect(checkDraft(draftOf(acoustic)).body).toMatchObject({
      posterKey: acoustic.posterKey,
      startsAt: "2026-12-10T21:00:00+07:00",
      endsAt: "2026-12-11T01:00:00+07:00",
      performerFee: "2500.00",
    });
  });
});

describe("ขายตั๋ว fields (BRIEF-145 P-2, P-3, P-7)", () => {
  const ticketed = { ...filled, kind: "ticketed" as const };
  const MONEY = "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง";
  const PAIR = "ใส่ราคา early bird และวันสิ้นสุดให้ครบ";

  it("starts empty with the default caps", () => {
    expect(emptyDraft()).toMatchObject({ price: "", earlyPrice: "", earlyUntil: null, capacity: "", maxPerOrder: "6", maxPerPhone: "10" });
  });

  it("sends every sale key for a ticketed event: empty → null, caps as numbers, early bird to the next midnight", () => {
    expect(checkDraft(ticketed).body).toMatchObject({
      ticketPrice: null,
      earlyBirdPrice: null,
      earlyBirdUntil: null,
      capacity: null,
      maxPerOrder: 6,
      maxPerPhone: 10,
    });
    const full = { ...ticketed, price: "1,300.00", earlyPrice: "250", earlyUntil: "2026-12-14", capacity: " 80 ", maxPerOrder: "4", maxPerPhone: "8" };
    expect(checkDraft(full).body).toMatchObject({
      ticketPrice: "1300.00",
      earlyBirdPrice: "250",
      earlyBirdUntil: "2026-12-15T00:00:00+07:00",
      capacity: 80,
      maxPerOrder: 4,
      maxPerPhone: 8,
    });
  });

  it("sends no sale key for an open event, whatever the hidden fields hold", () => {
    const body = checkDraft({ ...filled, price: "abc", maxPerOrder: "" }).body;
    expect(body).not.toBeNull();
    for (const key of ["ticketPrice", "earlyBirdPrice", "earlyBirdUntil", "capacity", "maxPerOrder", "maxPerPhone"]) {
      expect(body).not.toHaveProperty(key);
    }
  });

  it("names each sale field in error with the contract's message", () => {
    expect(checkDraft({ ...ticketed, price: "abc", earlyPrice: "250.00", capacity: "0", maxPerOrder: "" }).errors).toEqual({
      price: MONEY,
      earlyUntil: PAIR,
      capacity: "จำนวนที่นั่งต้องเป็น 1–10000",
      maxPerOrder: "ใส่ได้ 1–50 ใบ",
    });
    expect(checkDraft({ ...ticketed, earlyUntil: "2026-12-14", capacity: "abc", maxPerPhone: "51" }).errors).toEqual({
      earlyPrice: PAIR,
      capacity: "จำนวนที่นั่งต้องเป็น 1–10000",
      maxPerPhone: "ใส่ได้ 1–50 ใบ",
    });
    expect(checkDraft({ ...ticketed, capacity: "10001", maxPerOrder: "2.5" }).errors).toEqual({
      capacity: "จำนวนที่นั่งต้องเป็น 1–10000",
      maxPerOrder: "ใส่ได้ 1–50 ใบ",
    });
  });

  it("reads an event's sale values back, the early bird as the picked day", () => {
    const [acoustic] = eventSeed();
    if (!acoustic) throw new Error("no fixture");
    const onSale = {
      ...acoustic,
      kind: "ticketed" as const,
      ticketPrice: "300.00",
      earlyBirdPrice: "250.00",
      earlyBirdUntil: "2026-12-05T17:00:00.000Z",
      capacity: 80,
    };
    expect(draftOf(onSale)).toMatchObject({
      price: "300.00",
      earlyPrice: "250.00",
      earlyUntil: "2026-12-05",
      capacity: "80",
      maxPerOrder: "6",
      maxPerPhone: "10",
    });
  });
});
