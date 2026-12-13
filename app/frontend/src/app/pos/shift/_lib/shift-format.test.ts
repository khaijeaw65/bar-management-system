import { describe, expect, it } from "vitest";
import { buddhistDate, elapsedSince, reasonText, shiftClock, shiftLabel } from "./shift-format";

const shift = { openedAt: "2026-12-09T11:00:00.000Z", businessDate: "2026-12-09" };

describe("shift formatting (P-8, PS1, PG2)", () => {
  it("names the shift by its Bangkok open time and business date", () => {
    expect(shiftClock(shift)).toBe("18:00");
    expect(shiftLabel(shift)).toBe("กะ 18:00 · 9 ธ.ค.");
  });

  it("elapsed time in hours and minutes, never negative", () => {
    expect(elapsedSince(shift.openedAt, Date.parse("2026-12-09T19:04:00Z"))).toBe("8 ชม. 4 นาที");
    expect(elapsedSince(shift.openedAt, Date.parse("2026-12-09T10:00:00Z"))).toBe("0 ชม. 0 นาที");
  });

  it("the open dialog's Buddhist-year date", () => {
    expect(buddhistDate("2026-12-09")).toBe("9 ธ.ค. 2569");
  });

  it("hand-confirm reason codes read in Thai; free text passes through", () => {
    expect(reasonText("direct_transfer")).toBe("ลูกค้าโอนเข้าบัญชีร้านโดยตรง");
    expect(reasonText("สลิปอ่านไม่ได้")).toBe("สลิปอ่านไม่ได้");
  });
});
