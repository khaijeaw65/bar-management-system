"use client";

import type { Supplier } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Pencil } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line-hairline px-3 py-3 align-middle";

const terms = (days: number) => (days === 0 ? "เงินสด" : `เครดิต ${days} วัน`);

// P-3 rows; fixed layout so long names truncate at 1024. No ส่งรายการ / ค้างจ่าย columns (P-12: no API behind them).
export function SuppliersTable({ rows, onOpen }: Readonly<{ rows: Supplier[]; onOpen: (supplier: Supplier) => void }>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="ผู้ขาย" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={head}>ผู้ขาย</th>
            <th scope="col" className={cn(head, "w-56")}>ติดต่อ</th>
            <th scope="col" className={cn(head, "w-40")}>เงื่อนไข</th>
            <th scope="col" className={cn(head, "w-14")}><span className="sr-only">แก้ไข</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="cursor-pointer hover:bg-surface-press" onClick={() => onOpen(row)}>
              <th scope="row" className={cn(cell, "text-left font-normal")}>
                <span className="block truncate text-body-strong text-text-body">{row.name}</span>
              </th>
              <td className={cell}>
                <span className="block truncate">{row.contactName ?? "—"}</span>
                <span className="block truncate text-small text-text-muted">{row.lineId ? `LINE ${row.lineId}` : "ไม่มี LINE"}</span>
              </td>
              <td className={cell}>{terms(row.creditDays)}</td>
              <td className={cn(cell, "text-right")} onClick={(event) => event.stopPropagation()}>
                <Button isIconOnly size="sm" variant="ghost" aria-label={`แก้ไข ${row.name}`} onPress={() => onOpen(row)}>
                  <Pencil aria-hidden size={16} />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
