"use client";

import { Button } from "@heroui/react";
import { HISTORY_FILTERS, HISTORY_RANGES, type HistoryFilter, type HistoryRange } from "../_lib/history";

interface HistoryToolbarProps {
  range: HistoryRange;
  filter: HistoryFilter;
  counts: Record<HistoryFilter, number>;
  onRange: (range: HistoryRange) => void;
  onFilter: (filter: HistoryFilter) => void;
}

// ·4 bar: single-select chips with counts on the left (ทั้งหมด stays at 0), the 7 / 30 / 90 วัน range on the right (AC 5–6).
export function HistoryToolbar({ range, filter, counts, onRange, onFilter }: Readonly<HistoryToolbarProps>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="ตัวกรองประวัติกะ" className="flex flex-wrap gap-1.5">
        {HISTORY_FILTERS.map((chip) => (
          <Button key={chip.value} size="sm" variant={chip.value === filter ? "primary" : "secondary"} aria-pressed={chip.value === filter} onPress={() => onFilter(chip.value)}>
            {chip.label}
            <span className="text-small tabular-nums opacity-80">{counts[chip.value]}</span>
          </Button>
        ))}
      </div>
      <div role="group" aria-label="ช่วงเวลา" className="flex gap-1 rounded-btn bg-bg-sunken p-1">
        {HISTORY_RANGES.map((option) => (
          <Button key={option.days} size="sm" variant={option.days === range ? "primary" : "ghost"} aria-pressed={option.days === range} onPress={() => onRange(option.days)}>
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
