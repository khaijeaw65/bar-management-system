import { describe, expect, it } from "vitest";
import { privateBanner } from "./banner";

describe("privateBanner", () => {
  it("names whole-bar nights within 30 days", () => {
    expect(privateBanner(["2026-12-19", "2027-01-16", "2027-01-23"], "2026-12-10")).toEqual({
      title: "ส. 19 ธ.ค. ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)",
      body: "ร้านถูกจองเหมาทั้งร้านคืนนั้น · วันอื่นจองโต๊ะได้ตามปกติ",
    });
  });

  it("joins two with และ, keeps at most three, skips past nights", () => {
    expect(privateBanner(["2026-12-26", "2026-12-19"], "2026-12-10")?.title).toBe(
      "ส. 19 ธ.ค. และ ส. 26 ธ.ค. ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)",
    );
    expect(privateBanner(["2026-12-09", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"], "2026-12-10")?.title).toBe(
      "ศ. 11 ธ.ค. ส. 12 ธ.ค. และ อา. 13 ธ.ค. ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)",
    );
  });

  it("includes today + 30 days, and none → null", () => {
    expect(privateBanner(["2027-01-09"], "2026-12-10")).not.toBeNull();
    expect(privateBanner(["2027-01-10"], "2026-12-10")).toBeNull();
    expect(privateBanner([], "2026-12-10")).toBeNull();
  });
});
