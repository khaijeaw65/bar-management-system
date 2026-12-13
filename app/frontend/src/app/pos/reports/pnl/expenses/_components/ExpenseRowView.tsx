"use client";

import type { ExpenseRow } from "@bar/contracts";
import { Button, Chip } from "@heroui/react";
import { Lock, Pencil, Trash2 } from "lucide-react";
import { formatShortDate } from "@/lib/utils/business-date";
import { cn } from "@/lib/utils/cn";
import { thb } from "../../_lib/money";
import { categoryLabel, rowTitle, SOURCE_LABELS, SOURCE_TONES } from "../_lib/sources";

interface ExpenseRowViewProps {
  row: ExpenseRow;
  onEdit: (row: ExpenseRow) => void;
  onDelete: (row: ExpenseRow) => void;
}

// Board EX row (Screen.dc.html:51): date · item · category · source · amount · actions. Below sm the row stacks:
// title left, amount right, "date · category · source" under them (phone · 390).
export function ExpenseRowView({ row, onEdit, onDelete }: Readonly<ExpenseRowViewProps>) {
  const title = rowTitle(row);
  const date = formatShortDate(row.incurredOn);
  const category = categoryLabel(row);
  return (
    <tr className="flex flex-wrap items-center gap-x-3 border-b border-line-hairline py-2 sm:table-row">
      <td className="hidden py-2 pr-3 tabular-nums sm:table-cell">{date}</td>
      <th scope="row" className="min-w-0 flex-1 truncate py-2 pr-3 text-left font-medium">{title}</th>
      <td className={cn("hidden py-2 pr-3 sm:table-cell", row.categoryDeleted ? "text-text-faint" : "text-text-body")}>{category}</td>
      <td className="hidden py-2 pr-3 sm:table-cell">
        <Chip size="sm" variant="soft" color={SOURCE_TONES[row.source]}>{SOURCE_LABELS[row.source]}</Chip>
      </td>
      <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">{thb(row.amount)}</td>
      <td className="py-1 text-right whitespace-nowrap">
        {row.source === "manual" ? (
          <span className="inline-flex">
            <Button isIconOnly size="sm" variant="ghost" aria-label={`แก้ไข ${title}`} onPress={() => onEdit(row)}><Pencil aria-hidden size={16} /></Button>
            <Button isIconOnly size="sm" variant="ghost" aria-label={`ลบ ${title}`} onPress={() => onDelete(row)}><Trash2 aria-hidden size={16} /></Button>
          </span>
        ) : (
          <span title="แก้ที่ต้นทาง" className="inline-flex items-center gap-1 text-small text-text-faint">
            <Lock aria-hidden size={14} />
            <span className="hidden sm:inline">แก้ที่ต้นทาง</span>
          </span>
        )}
      </td>
      <td className="w-full pb-1 text-small text-text-muted sm:hidden">{`${date} · ${category} · ${SOURCE_LABELS[row.source]}`}</td>
    </tr>
  );
}
