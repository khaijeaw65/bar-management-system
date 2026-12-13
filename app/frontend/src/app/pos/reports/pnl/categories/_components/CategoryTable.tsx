"use client";

import type { ExpenseCategory } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { Lock } from "lucide-react";
import type { CountedCategory } from "../_lib/counts";
import { CategoryMenu, type CategoryAction } from "./CategoryMenu";

interface CategoryTableProps {
  rows: readonly CountedCategory[];
  countHeader: string;
  onAction: (action: CategoryAction, category: ExpenseCategory) => void;
}

// recurring·4 (CA): name · the month's count · open templates · status · menu (system row: lock + ระบบ, PS5).
export function CategoryTable({ rows, countHeader, onAction }: Readonly<CategoryTableProps>) {
  return (
    <div className="overflow-x-auto">
      <table aria-label="หมวดค่าใช้จ่าย" className="w-full min-w-120 text-body-md">
        <thead className="border-b border-line text-left text-small text-text-muted">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">หมวด</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium whitespace-nowrap">{countHeader}</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">ค่าใช้จ่ายประจำ</th>
            <th scope="col" className="py-2 pr-3 font-medium">สถานะ</th>
            <th scope="col"><span className="sr-only">จัดการ</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ category, expenses, templates }) => (
            <tr key={category.id} className="border-b border-line-hairline">
              <th scope="row" className="py-2 pr-3 text-left font-medium">{category.name}</th>
              <td className="py-2 pr-3 text-right tabular-nums">{expenses}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{templates}</td>
              <td className="py-2 pr-3">
                <Chip size="sm" variant="soft" color={category.isActive ? "success" : "default"}>{category.isActive ? "ใช้อยู่" : "ปิดใช้"}</Chip>
              </td>
              <td className="py-1 text-right">
                {category.isSystem ? (
                  <span title="หมวดระบบ — แก้ / ลบไม่ได้" className="inline-flex items-center gap-1 text-small text-text-faint"><Lock aria-hidden size={14} />ระบบ</span>
                ) : (
                  <CategoryMenu category={category} onAction={onAction} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
