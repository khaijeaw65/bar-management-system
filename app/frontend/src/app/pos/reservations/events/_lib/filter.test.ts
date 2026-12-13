import type { Event } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { eventSeed } from "@/mocks/events";
import { filterEvents } from "./filter";
import { isEditable, statusBadge, subLine } from "./row";

// The §6 fixtures on the §6 clock: พฤ. 10 ธ.ค. 2569 18:00 Bangkok.
const NOW = Date.parse("2026-12-10T11:00:00Z");
const events = eventSeed();
const titles = (rows: Event[]) => rows.map((row) => row.title);
const named = (title: string) => {
  const found = events.find((event) => event.title === title);
  if (!found) throw new Error(`no fixture ${title}`);
  return found;
};

describe("event chips (P-2)", () => {
  it("upcoming first by start, then those ended in the last 7 days, newest first", () => {
    expect(titles(filterEvents(events, "upcoming", NOW))).toEqual([
      "Acoustic Thursday — Fon & Pete",
      "Vinyl Night vol.3",
      "ดูบอลคืนดึก",
      "งานวันเกิดคุณจี (เหมาร้าน)",
      "Live jazz — Somchai Trio",
    ]);
  });

  it("drafts only", () => {
    expect(titles(filterEvents(events, "draft", NOW))).toEqual(["Vinyl Night vol.4"]);
  });

  it("ended and cancelled, newest first", () => {
    expect(titles(filterEvents(events, "ended", NOW))).toEqual([
      "งานเลี้ยงบริษัท (เหมาร้าน)",
      "Live jazz — Somchai Trio",
      "Halloween Night",
    ]);
  });

  it("keeps an event that ended exactly 7 days ago and drops it a moment later", () => {
    const jazz = named("Live jazz — Somchai Trio");
    const limit = Date.parse(jazz.endsAt) + 7 * 86_400_000;
    expect(titles(filterEvents([jazz], "upcoming", limit))).toEqual([jazz.title]);
    expect(filterEvents([jazz], "upcoming", limit + 1)).toEqual([]);
  });
});

describe("event rows (P-3)", () => {
  it("status words", () => {
    expect(statusBadge(named("Vinyl Night vol.4"), NOW).label).toBe("ร่าง");
    expect(statusBadge(named("งานเลี้ยงบริษัท (เหมาร้าน)"), NOW).label).toBe("ยกเลิกแล้ว");
    expect(statusBadge(named("งานวันเกิดคุณจี (เหมาร้าน)"), NOW).label).toBe("ยืนยันแล้ว");
    expect(statusBadge(named("Live jazz — Somchai Trio"), NOW).label).toBe("จบแล้ว");
    expect(statusBadge(named("Vinyl Night vol.3"), NOW).label).toBe("เผยแพร่แล้ว");
  });

  it("sub-line holds the parts that apply", () => {
    expect(subLine(named("Acoustic Thursday — Fon & Pete"))).toBe("ค่านักดนตรี ฿2,500.00");
    expect(subLine(named("ดูบอลคืนดึก"))).toBe("ไม่มีโปสเตอร์ — ใช้สีหมวด");
    expect(subLine({ ...named("ดูบอลคืนดึก"), performerFee: "1500.00" })).toBe("ค่านักดนตรี ฿1,500.00 · ไม่มีโปสเตอร์ — ใช้สีหมวด");
    expect(subLine(named("Vinyl Night vol.3"))).toBe("ตั๋ว ฿300.00 · ขายแล้ว 68 / 80");
    expect(subLine(named("งานวันเกิดคุณจี (เหมาร้าน)"))).toBe("มาจากการจองเหมาร้าน · แก้ที่การจอง");
  });

  it("only a ticketed or open event that has not ended or been cancelled is editable", () => {
    expect(events.filter((event) => isEditable(event, NOW)).map((event) => event.title)).toEqual([
      "Acoustic Thursday — Fon & Pete",
      "Vinyl Night vol.3",
      "ดูบอลคืนดึก",
      "Vinyl Night vol.4",
    ]);
  });
});
