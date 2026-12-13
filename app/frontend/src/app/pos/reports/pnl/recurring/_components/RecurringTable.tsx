"use client";

import type { RecurringExpense } from "@bar/contracts";
import { RecurringRow } from "./RecurringRow";

interface RecurringTableProps {
  rows: readonly RecurringExpense[];
  onChange: (row: RecurringExpense) => void;
  onEnd: (row: RecurringExpense) => void;
}

// recurring·1 (board RC): API order (activeFrom desc, then name). Scrolls sideways on a phone (no phone board).
export function RecurringTable({ rows, onChange, onEnd }: Readonly<RecurringTableProps>) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="ค่าใช้จ่ายประจำ" className="w-full min-w-160 text-body-md">
        <thead className="border-b border-line text-left text-small text-text-muted">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">รายการ</th>
            <th scope="col" className="py-2 pr-3 font-medium">หมวด</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">ต่อเดือน</th>
            <th scope="col" className="py-2 pr-3 font-medium">ช่วงที่ใช้</th>
            <th scope="col" className="py-2 pr-3 font-medium">สถานะ</th>
            <th scope="col"><span className="sr-only">จัดการ</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => <RecurringRow key={row.id} row={row} onChange={onChange} onEnd={onEnd} />)}
        </tbody>
      </table>
    </div>
  );
}
