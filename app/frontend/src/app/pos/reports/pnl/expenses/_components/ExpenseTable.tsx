"use client";

import type { ExpenseRow } from "@bar/contracts";
import { formatMonth } from "../../_lib/months";
import { sumAmounts, thb } from "../../_lib/money";
import { ExpenseRowView } from "./ExpenseRowView";

interface ExpenseTableProps {
  month: string;
  rows: readonly ExpenseRow[];
  /** The source chip that filters the rows, or null for ทั้งหมด — the total says which rows it adds up. */
  filterLabel: string | null;
  onEdit: (row: ExpenseRow) => void;
  onDelete: (row: ExpenseRow) => void;
}

// AC 1: rows in API order (P-3) and the total "รวม <เดือน> (<n> รายการ) ฿…" (board EX.totalLabel / EX.total).
export function ExpenseTable({ month, rows, filterLabel, onEdit, onDelete }: Readonly<ExpenseTableProps>) {
  return (
    <table aria-label="ค่าใช้จ่าย" className="block w-full text-body-md sm:table">
      <thead className="hidden border-b border-line text-left text-small text-text-muted sm:table-header-group">
        <tr>
          <th scope="col" className="py-2 pr-3 font-medium">วันที่</th>
          <th scope="col" className="py-2 pr-3 font-medium">รายการ</th>
          <th scope="col" className="py-2 pr-3 font-medium">หมวด</th>
          <th scope="col" className="py-2 pr-3 font-medium">ที่มา</th>
          <th scope="col" className="py-2 pr-3 text-right font-medium">จำนวน</th>
          <th scope="col"><span className="sr-only">จัดการ</span></th>
        </tr>
      </thead>
      <tbody className="block sm:table-row-group">
        {rows.map((row) => (
          <ExpenseRowView key={`${row.source}-${row.sourceRef}`} row={row} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </tbody>
      <tfoot className="block sm:table-footer-group">
        <tr data-testid="expense-total" className="flex items-center justify-between gap-3 py-3 font-semibold sm:table-row">
          <td colSpan={4} className="sm:py-3">{`รวม ${formatMonth(month)}${filterLabel ? ` · ${filterLabel}` : ""} (${rows.length} รายการ)`}</td>
          <td className="text-right tabular-nums whitespace-nowrap sm:py-3 sm:pr-3">{thb(sumAmounts(rows.map((row) => row.amount)))}</td>
          <td className="hidden sm:table-cell" />
        </tr>
      </tfoot>
    </table>
  );
}
