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
