"use client";

import type { RecurringExpense } from "@bar/contracts";
import { Button, Chip } from "@heroui/react";
import { CircleStop, Pencil } from "lucide-react";
import { thb } from "../../_lib/money";
import { endedNote, spanText, STATUS_LABELS, STATUS_TONES } from "../_lib/status";

interface RecurringRowProps {
  row: RecurringExpense;
  onChange: (row: RecurringExpense) => void;
  onEnd: (row: RecurringExpense) => void;
}

// Board RC row: name · category · per month · span · status · actions. Change only on an active template (P-5);
// an ended one has no actions.
export function RecurringRow({ row, onChange, onEnd }: Readonly<RecurringRowProps>) {
  const note = endedNote(row);
  return (
    <tr className="border-b border-line-hairline">
      <th scope="row" className="py-2 pr-3 text-left font-medium">{row.name}</th>
      <td className="py-2 pr-3">{row.categoryName}</td>
      <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">{thb(row.amount)}</td>
      <td className="py-2 pr-3">
        <span className="whitespace-nowrap">{spanText(row)}</span>
        {note ? <span className="block text-small text-text-muted">{note}</span> : null}
      </td>
      <td className="py-2 pr-3"><Chip size="sm" variant="soft" color={STATUS_TONES[row.status]}>{STATUS_LABELS[row.status]}</Chip></td>
      <td className="py-1 text-right whitespace-nowrap">
        {row.status === "active" ? (
          <Button isIconOnly size="sm" variant="ghost" aria-label={`เปลี่ยนจำนวน ${row.name}`} onPress={() => onChange(row)}><Pencil aria-hidden size={16} /></Button>
        ) : null}
        {row.status === "ended" ? null : (
          <Button isIconOnly size="sm" variant="ghost" aria-label={`สิ้นสุด ${row.name}`} onPress={() => onEnd(row)}><CircleStop aria-hidden size={16} /></Button>
        )}
      </td>
    </tr>
  );
}
