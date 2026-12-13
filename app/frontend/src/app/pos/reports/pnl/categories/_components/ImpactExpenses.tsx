"use client";

import type { ExpenseRow } from "@bar/contracts";
import { Button } from "@heroui/react";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { formatShortDate } from "@/lib/utils/business-date";
import { formatMonthRange } from "../../_lib/months";
import { sumAmounts, thb } from "../../_lib/money";

const LATEST = 3;

// recurring·7 (DL, F13): a summary line, the latest 3 and "ดูทั้งหมด n รายการ" that opens the whole list in place.
export function ImpactExpenses({ rows }: Readonly<{ rows: readonly ExpenseRow[] }>) {
  const [open, setOpen] = useState(false);
  const total = thb(sumAmounts(rows.map((row) => row.amount)));
  const range = formatMonthRange(rows[rows.length - 1].incurredOn.slice(0, 7), rows[0].incurredOn.slice(0, 7));
  const shown = open ? rows : rows.slice(0, LATEST);
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-small font-semibold text-warning"><TriangleAlert aria-hidden size={16} />{`ค่าใช้จ่าย ${rows.length} รายการ · ${total} (${range})`}</p>
      <div className="flex items-center justify-between text-small text-text-muted">
        <span>{open ? "ค่าใช้จ่ายในหมวดนี้ · ทั้งหมด" : `ล่าสุด ${Math.min(LATEST, rows.length)} รายการ`}</span>
        {open ? <Button size="sm" variant="ghost" onPress={() => setOpen(false)}>ย่อรายการ</Button> : null}
      </div>
      <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-lg bg-bg-sunken p-2 text-small">
        {shown.map((row) => (
          <li key={row.sourceRef} className="flex gap-2">
            <span className="w-14 shrink-0 tabular-nums text-text-muted">{formatShortDate(row.incurredOn)}</span>
            {/* P-4: a manual row without a note reads as its category. */}
            <span className="min-w-0 flex-1 truncate">{row.label ?? row.categoryName}</span>
            <span className="tabular-nums">{thb(row.amount)}</span>
          </li>
        ))}
      </ul>
      {!open && rows.length > LATEST ? <Button size="sm" variant="ghost" className="self-start" onPress={() => setOpen(true)}>{`ดูทั้งหมด ${rows.length} รายการ`}</Button> : null}
      <p className="flex justify-between text-small font-semibold"><span>{`รวม ${rows.length} รายการ`}</span><span className="tabular-nums">{total}</span></p>
    </div>
  );
}
