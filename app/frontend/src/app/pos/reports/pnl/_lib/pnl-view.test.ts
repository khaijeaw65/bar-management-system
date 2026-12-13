import type { Pnl, PnlFigures } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { chartValue, columnLabels, costOfSales, delta, grossMargin, heroLabel, isEmpty, partialNote, spanText, thb0 } from "./pnl-view";

const figures = (patch: Partial<PnlFigures> = {}): PnlFigures => ({
  revenue: "0.00",
  costSold: "0.00",
  comps: "0.00",
  waste: "0.00",
  loss: "0.00",
  grossProfit: "0.00",
  otherIncome: { total: "0.00", lines: [] },
  expenses: { total: "0.00", byCategory: [] },
  buckets: { soldLines: 0, compLines: 0, wasteLines: 0, returnedLines: 0 },
  linesWithoutCost: 0,
  ...patch,
});

const pnl = (period: Pnl["period"], partial: boolean, from: string, previousFrom: string, previousTo: string): Pnl => ({
  period,
  from,
  to: from,
  partial,
  current: figures(),
  previous: { ...figures(), from: previousFrom, to: previousTo },
});

describe("P&L figures (BRIEF-135 P-2, P-10)", () => {
  it("cards drop the satang and keep the sign", () => {
    expect(thb0("412000.00")).toBe("฿412,000");
    expect(thb0("-1000.40")).toBe("−฿1,000");
  });

  it("delta: from zero is ใหม่, a rising cost is bad news, under 0.05 % is neutral", () => {
    expect(delta("61500.00", "56900.00")).toEqual({ text: "+8.1 %", tone: "good" });
    expect(delta("131000.00", "124100.00", true)).toEqual({ text: "+5.6 %", tone: "bad" });
    expect(delta("90.00", "100.00", true)).toEqual({ text: "-10.0 %", tone: "good" });
    expect(delta("100.01", "100.00")).toEqual({ text: "+0.0 %", tone: "flat" });
    expect(delta("5.00", "0.00")).toEqual({ text: "ใหม่", tone: "flat" });
    expect(delta("0.00", "0.00")).toEqual({ text: "—", tone: "flat" });
    expect(delta("-50.00", "-100.00")).toEqual({ text: "+50.0 %", tone: "good" });
  });

  it("the cost group sums every line cost; margin needs revenue; chart labels are in thousands", () => {
    const month = figures({ revenue: "412000.00", grossProfit: "267000.00", costSold: "131000.00", comps: "4200.00", waste: "3600.00", loss: "6200.00" });
    expect(costOfSales(month)).toBe("145000.00");
    expect(grossMargin(month)).toBe("64.8 % ของรายได้");
    expect(grossMargin(figures())).toBe("—");
    expect(chartValue("61500.00")).toBe("61.5k");
  });

  it("empty = no money and no lines", () => {
    expect(isEmpty(figures())).toBe(true);
    expect(isEmpty(figures({ revenue: "1.00" }))).toBe(false);
    expect(isEmpty(figures({ buckets: { soldLines: 0, compLines: 1, wasteLines: 0, returnedLines: 0 } }))).toBe(false);
  });

  it("names the span before per unit, running or not", () => {
    const full = pnl("month", false, "2026-11-01", "2026-10-01", "2026-10-31");
    const running = pnl("month", true, "2026-12-01", "2026-11-01", "2026-11-10");
    const today = pnl("day", true, "2026-12-10", "2026-12-03", "2026-12-03");
    const year = pnl("year", true, "2026-01-01", "2025-01-01", "2025-12-10");
    expect([full, running, today, year].map(spanText)).toEqual(["ต.ค.", "พ.ย. 1–10", "พฤ. 3 ธ.ค.", "2568"]);
    expect(heroLabel(running, "10:00")).toBe("กำไรสุทธิ · ธ.ค. ถึงวันนี้");
    expect(heroLabel(year, "10:00")).toBe("กำไรสุทธิ · ปีนี้ถึง 10 ธ.ค.");
    expect(columnLabels(running, "10:00")).toEqual({ now: "ธ.ค. 2569 (ถึงวันนี้)", before: "พ.ย. (1–10)" });
    expect(partialNote(full, "10:00")).toBeNull();
    expect(partialNote(today, "10:00")).toBe("วันนี้ยังไม่สิ้นสุด · เทียบกับ พฤ. 3 ธ.ค. ถึง 10:00");
    expect(partialNote(year, "10:00")).toBe("ปีนี้ยังไม่สิ้นสุด · เทียบกับ 1 ม.ค.–10 ธ.ค. 2568");
  });
});
