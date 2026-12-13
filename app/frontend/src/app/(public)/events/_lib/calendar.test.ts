import { describe, expect, it } from "vitest";
import { calendarMonth, horizonMonth, type CalendarCell } from "./calendar";

const TODAY = "2026-12-10";
const dayCell = (cells: CalendarCell[], day: number) =>
  cells.find((cell) => cell.kind === "day" && cell.day === day);

describe("calendarMonth", () => {
  it("this month: Sunday-first blanks, past and taken days, no ‹", () => {
    const month = calendarMonth({ month: "2026-12", today: TODAY, closedDates: ["2026-12-19"], horizonMonths: 6 });
    expect(month.title).toBe("ธ.ค. 2569");
    expect(month.cells.filter((cell) => cell.kind === "blank")).toHaveLength(2);
    expect(month.cells.filter((cell) => cell.kind === "day")).toHaveLength(31);
    expect(dayCell(month.cells, 9)).toMatchObject({ past: true, taken: false, label: "9 ธ.ค. 2569" });
    expect(dayCell(month.cells, 10)).toMatchObject({ past: false, taken: false });
    expect(dayCell(month.cells, 19)).toMatchObject({ past: false, taken: true, label: "19 ธ.ค. 2569" });
    expect([month.canPrev, month.canNext]).toEqual([false, true]);
    expect(month.hint).toBe("เลือกได้ถึง มิ.ย. 2570 (ล่วงหน้า 6 เดือน) · วันที่ขีดฆ่า = มีงานเหมาร้านแล้ว");
  });

  it("the horizon month: whole month open, no ›, last-month hint", () => {
    expect(horizonMonth(TODAY, 6)).toBe("2027-06");
    const month = calendarMonth({ month: "2027-06", today: TODAY, closedDates: [], horizonMonths: 6 });
    expect(month.title).toBe("มิ.ย. 2570");
    expect(dayCell(month.cells, 30)).toMatchObject({ past: false, taken: false, label: "30 มิ.ย. 2570" });
    expect([month.canPrev, month.canNext]).toEqual([true, false]);
    expect(month.hint).toBe("เดือนสุดท้ายที่รับจอง (ล่วงหน้า 6 เดือน)");
  });
});
