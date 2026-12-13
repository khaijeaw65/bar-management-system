"use client";

import { FinanceSelect } from "../../_components/FinanceSelect";
import { pastMonthOptions } from "../../_lib/months";

interface MonthSelectProps {
  month: string;
  current: string;
  onChange: (month: string) => void;
}

// AC 1 · P-2: this month and the 12 before it, newest first.
export function MonthSelect({ month, current, onChange }: Readonly<MonthSelectProps>) {
  return <FinanceSelect label="เดือน" value={month} options={pastMonthOptions(current)} className="w-full sm:w-56" onChange={onChange} />;
}
