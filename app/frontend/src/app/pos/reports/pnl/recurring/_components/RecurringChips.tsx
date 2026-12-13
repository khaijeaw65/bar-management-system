"use client";

import type { RecurringExpense } from "@bar/contracts";
import { Button } from "@heroui/react";
import { FILTERS, inFilter, type RecurringFilter } from "../_lib/status";

interface RecurringChipsProps {
  rows: readonly RecurringExpense[];
  filter: RecurringFilter;
  onChoose: (filter: RecurringFilter) => void;
}

// recurring·1 / ·3 (board RC.filters): open (active + upcoming) or ended, with counts.
export function RecurringChips({ rows, filter, onChoose }: Readonly<RecurringChipsProps>) {
  return (
    <div role="group" aria-label="สถานะค่าใช้จ่ายประจำ" className="flex flex-wrap gap-1.5">
      {FILTERS.map((chip) => {
        const pressed = chip.key === filter;
        return (
          <Button key={chip.key} size="sm" variant={pressed ? "primary" : "secondary"} aria-pressed={pressed} onPress={() => onChoose(chip.key)}>
            {chip.label}
            <span className="text-small tabular-nums opacity-80">{rows.filter((row) => inFilter(row, chip.key)).length}</span>
          </Button>
        );
      })}
    </div>
  );
}
