import { describe, expect, it } from "vitest";
import { publicVenueFixture } from "@/mocks/public-site";
import { hoursRows, listedHours, openNowLine, todayLine } from "./hours";

const hours = publicVenueFixture.hours;
if (hours === null) throw new Error("fixture has hours");
// Bangkok wall clock → instant.
const at = (wall: string) => new Date(`${wall}+07:00`);
const shut = { open: "18:00", close: "02:00", closed: true };
const never = { mon: shut, tue: shut, wed: shut, thu: shut, fri: shut, sat: shut, sun: shut };

describe("openNowLine", () => {
  it("open now shows the close", () => {
    expect(openNowLine(hours, at("2026-12-10T19:56:00"))).toBe("เปิดอยู่ · ปิด 02:00");
  });

  it("after midnight belongs to the evening before", () => {
    expect(openNowLine(hours, at("2026-12-11T01:30:00"))).toBe("เปิดอยู่ · ปิด 02:00");
    // Tue closes 01:00 → at 01:30 on Wednesday the bar is closed until Wednesday 18:00.
    expect(openNowLine(hours, at("2026-12-09T01:30:00"))).toBe("เปิดวันนี้ 18:00");
  });

  it("before today's open", () => {
    expect(openNowLine(hours, at("2026-12-10T15:00:00"))).toBe("เปิดวันนี้ 18:00");
  });

  it("closed today → the next open day", () => {
    // Monday is closed; Sunday's late hours end at 02:00.
    expect(openNowLine(hours, at("2026-12-14T12:00:00"))).toBe("ปิดอยู่ · เปิดวันอังคาร 18:00");
  });

  it("past a same-day close → the next open day", () => {
    const sameDay = { ...hours, thu: { open: "10:00", close: "16:00", closed: false } };
    expect(openNowLine(sameDay, at("2026-12-10T17:00:00"))).toBe("ปิดอยู่ · เปิดวันศุกร์ 18:00");
  });

  it("never open → no line", () => {
    expect(openNowLine(never, at("2026-12-10T19:56:00"))).toBeNull();
  });
});

describe("hoursRows", () => {
  it("lists Sunday to Saturday, closed days and today", () => {
    expect(hoursRows(hours, at("2026-12-10T19:56:00"))).toEqual([
      { label: "อา", text: "18:00 – 02:00", closed: false, isToday: false },
      { label: "จ", text: "ปิด", closed: true, isToday: false },
      { label: "อ", text: "18:00 – 01:00", closed: false, isToday: false },
      { label: "พ", text: "18:00 – 01:00", closed: false, isToday: false },
      { label: "พฤ", text: "18:00 – 02:00", closed: false, isToday: true },
      { label: "ศ", text: "18:00 – 02:00", closed: false, isToday: false },
      { label: "ส", text: "18:00 – 02:00", closed: false, isToday: false },
    ]);
  });
});

describe("listedHours", () => {
  it("is the hours when any day opens, nothing for no hours or a week all closed", () => {
    expect(listedHours(hours)).toEqual(hours);
    expect(listedHours({ ...never, sat: { ...shut, closed: false } })).not.toBeNull();
    expect(listedHours(never)).toBeNull();
    expect(listedHours(null)).toBeNull();
  });
});

describe("todayLine", () => {
  it("names today and its hours, by the Bangkok calendar day", () => {
    expect(todayLine(hours, at("2026-12-10T19:56:00"))).toBe("วันนี้ พฤ. 18:00 – 02:00");
    // 01:30 on Friday is still Friday's row, though the bar is open from Thursday evening.
    expect(todayLine(hours, at("2026-12-11T01:30:00"))).toBe("วันนี้ ศ. 18:00 – 02:00");
  });

  it("says so on a closed day", () => {
    expect(todayLine(hours, at("2026-12-14T12:00:00"))).toBe("วันนี้ปิด");
  });
});
