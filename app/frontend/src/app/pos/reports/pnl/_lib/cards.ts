import type { Pnl } from "@bar/contracts";
import { delta, grossMargin, thb0, type Delta } from "./pnl-view";

export interface SummaryCard {
  label: string;
  value: string;
  note: Delta;
}

const flat = (text: string): Delta => ({ text, tone: "flat" });

// P-9: the four supporting cards (board tiles, Screen.dc.html:164); a day shows that day's income and expenses.
export function summaryCards({ period, current, previous }: Pnl): SummaryCard[] {
  const card = (label: string, amount: string, note: Delta): SummaryCard => ({ label, value: thb0(amount), note });
  const shared = [
    card("รายได้", current.revenue, delta(current.revenue, previous.revenue)),
    card("ต้นทุนขาย", current.costSold, delta(current.costSold, previous.costSold, true)),
  ];
  if (period === "day") {
    return [
      ...shared,
      card("รายได้อื่น (วันนั้น)", current.otherIncome.total, flat("—")),
      card("ค่าใช้จ่ายลงวันที่ (วันนั้น)", current.expenses.total, flat("ใบรับของไม่นับสต็อก")),
    ];
  }
  return [
    ...shared,
    card("กำไรขั้นต้น", current.grossProfit, flat(grossMargin(current))),
    card("รายได้อื่น", current.otherIncome.total, delta(current.otherIncome.total, previous.otherIncome.total)),
  ];
}
