import { describe, expect, it } from "vitest";
import { fixtureCurrent } from "@/mocks/shift-fixture";
import { confirmLines, openLines, stepItems, summaryLines, type RestockSummary } from "./steps";

const current = fixtureCurrent(new Set());
const untouched: RestockSummary = { low: 2, ticked: 0, sent: 0 };

describe("stepItems (CD-19 stp, AC 10)", () => {
  it("at ①: ① current, later steps todo with their counts", () => {
    const items = stepItems(current, untouched, 1);
    expect(items.map((item) => item.state)).toEqual(["current", "todo", "todo", "todo"]);
    expect(items[0]?.sub).toBe("รวม ฿20,200.00 · บิลค้าง 2 โต๊ะ ยกไปกะถัดไป");
    expect(items[1]?.sub).toBe("2 รายการรอตรวจ");
    expect(items[2]?.sub).toBe("2 รายการถึงเกณฑ์");
  });

  it("at ④ with skipped ② ③: both warn", () => {
    const items = stepItems(current, untouched, 4);
    expect(items.map((item) => item.state)).toEqual(["done", "warn", "warn", "current"]);
    expect(items[1]?.sub).toBe("ยังไม่ตรวจ 2 รายการ");
    expect(items[2]?.sub).toBe("ยังไม่ได้ส่ง 2 รายการ");
  });

  it("ticked but not sent warns on ③; sent is done", () => {
    expect(stepItems(current, { low: 2, ticked: 2, sent: 0 }, 4)[2]?.sub).toBe("ติ๊ก 2 · ยังไม่ส่ง");
    const sent = stepItems(current, { low: 2, ticked: 0, sent: 2 }, 4)[2];
    expect(sent?.state).toBe("done");
    expect(sent?.sub).toBe("ส่งเข้าต้องสั่ง 2 รายการ");
  });

  it("nothing to check or send: ② ③ done once passed", () => {
    const clean = fixtureCurrent(new Set(["noManual", "noTabs"]));
    const items = stepItems(clean, { low: 0, ticked: 0, sent: 0 }, 4);
    expect(items.map((item) => item.state)).toEqual(["done", "done", "done", "current"]);
    expect(items[1]?.sub).toBe("ไม่มีรายการ");
    expect(items[2]?.sub).toBe("ไม่มีของถึงเกณฑ์");
  });

  it("③ is not marked done while the inventory has not loaded", () => {
    expect(stepItems(current, { low: null, ticked: 0, sent: 0 }, 4)[2]?.state).toBe("todo");
  });
});

describe("④ and confirm lines (AC 11, 12)", () => {
  it("lists unticked transfers with table and amount, unsent stock and open tabs", () => {
    expect(openLines(current, untouched).map((line) => line.text)).toEqual([
      "ยังไม่ตรวจ 2 รายการ (T3 ฿600.00, T9 ฿600.00) — ขึ้นในสรุปของเจ้าของ",
      "ของใกล้หมด 2 รายการยังไม่ได้ส่ง",
      "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป",
    ]);
  });

  it("all clear when nothing is open", () => {
    expect(openLines(fixtureCurrent(new Set(["noManual", "noTabs"])), { low: 0, ticked: 0, sent: 0 })).toEqual([]);
  });

  it("the dialog warns about ticks not sent and counts what was sent", () => {
    expect(confirmLines(current, { low: 2, ticked: 2, sent: 1 })).toEqual([
      "ยังไม่ตรวจ 2 รายการ — ขึ้นสถานะ ยังไม่ตรวจ ในสรุปของเจ้าของ",
      "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป",
      "ติ๊ก 2 รายการแต่ยังไม่ได้ส่งเข้ารายการต้องสั่ง — กลับไปกดส่งก่อน หรือปิดโดยไม่ส่ง",
      "ส่งเข้ารายการต้องสั่งแล้ว 1 รายการ",
    ]);
  });

  it("summary lines carry the API money and no staff row", () => {
    const lines = summaryLines(current, untouched);
    expect(lines.map((line) => line.label)).not.toContain("เช็กเอาท์พนักงาน");
    expect(lines.find((line) => line.label === "รวมทั้งกะ")?.value).toBe("฿20,200.00");
    expect(lines.find((line) => line.label === "ยังไม่ตรวจ")).toMatchObject({ value: "2 รายการ", alert: true });
  });
});
