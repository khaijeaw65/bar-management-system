"use client";

import type { Reservation } from "@bar/contracts";
import { Button } from "@heroui/react";
import type { BookingRange } from "@/lib/reservations/range";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { FILTERS, filterCounts, type BookingFilter } from "@/lib/reservations/rows";

const RANGES: ReadonlyArray<{ value: BookingRange; label: string }> = [
  { value: "today", label: "วันนี้" },
  { value: "week", label: "7 วัน" },
  { value: "month", label: "เดือนนี้" },
];

interface BookingsToolbarProps {
  rows: Reservation[];
  range: BookingRange;
  filter: BookingFilter;
  onRange: (range: BookingRange) => void;
  onFilter: (filter: BookingFilter) => void;
}

// bk ·1: range on the left, status chips with counts beside it; the owner's รอคืน / ริบ chip last, only while n > 0 (BRIEF-136 P-7).
export function BookingsToolbar({ rows, range, filter, onRange, onFilter }: Readonly<BookingsToolbarProps>) {
  const counts = filterCounts(rows);
  const { can } = usePermissions();
  const chips = can("event:manage") && counts.resolve > 0 ? [...FILTERS, { value: "resolve" as const, label: "รอคืน / ริบ" }] : FILTERS;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="group" aria-label="ช่วงเวลา" className="flex gap-1 rounded-btn bg-bg-sunken p-1">
        {RANGES.map((option) => (
          <Button key={option.value} size="sm" variant={option.value === range ? "primary" : "ghost"} aria-pressed={option.value === range} onPress={() => onRange(option.value)}>
            {option.label}
          </Button>
        ))}
      </div>
      <div role="group" aria-label="ตัวกรองการจอง" className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <Button key={chip.value} size="sm" variant={chip.value === filter ? "primary" : "secondary"} aria-pressed={chip.value === filter} onPress={() => onFilter(chip.value)}>
            {chip.label}
            <span className="text-small tabular-nums opacity-80">{counts[chip.value]}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}
