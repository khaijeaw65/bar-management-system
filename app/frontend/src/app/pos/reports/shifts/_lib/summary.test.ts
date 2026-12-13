import { describe, expect, it } from "vitest";
import { HISTORY_IDS, historyDetail, historyFixture } from "@/mocks/shift-fixture";
import { carriedTabsLine, manualSub, reviewWarning } from "./summary";

function detailOf(id: string) {
  const entry = historyFixture().find((row) => row.item.id === id);
  if (!entry) throw new Error(`no fixture ${id}`);
  return historyDetail(entry);
}

describe("closed summary rules (BRIEF-133 AC 9–10)", () => {
  it("the carried-tables row: n tables, ไม่มีบิลค้าง at 0, nothing when not stored", () => {
    expect(carriedTabsLine(2)).toBe("บิลค้าง 2 โต๊ะ ยกไปกะถัดไป");
    expect(carriedTabsLine(0)).toBe("ไม่มีบิลค้าง");
    expect(carriedTabsLine(null)).toBeNull();
  });

  it("the hand-confirmed sub-line", () => {
    expect(manualSub(detailOf(HISTORY_IDS.d9))).toBe("2 รายการ · ยังไม่ตรวจ 1");
    expect(manualSub(detailOf(HISTORY_IDS.d7))).toBe("1 รายการ");
  });

  it("the review dialog lists every unchecked transfer together, or nothing", () => {
    expect(reviewWarning(detailOf(HISTORY_IDS.d9))).toBe("ยังไม่ตรวจ 1 รายการ (T9 ฿600.00) — ตรวจทานแล้วรายการนี้ยังคงสถานะ ยังไม่ตรวจ");
    expect(reviewWarning(detailOf(HISTORY_IDS.d7))).toBeNull();
  });
});
