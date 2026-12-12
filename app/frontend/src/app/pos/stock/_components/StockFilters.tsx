"use client";

import { Button } from "@heroui/react";
import { STOCK_FILTERS, type StockFilter } from "../_lib/filter";

// Single select; ทั้งหมด always selectable (ui.md CD-16 standard questions).
export function StockFilters({
  selected,
  counts,
  onSelect,
}: Readonly<{ selected: StockFilter; counts: Record<StockFilter, number>; onSelect: (filter: StockFilter) => void }>) {
  return (
    <div role="group" aria-label="ตัวกรอง" className="flex flex-wrap gap-2">
      {STOCK_FILTERS.map((filter) => (
        <Button
          key={filter.key}
          size="sm"
          variant={selected === filter.key ? "primary" : "secondary"}
          aria-pressed={selected === filter.key}
          onPress={() => onSelect(filter.key)}
        >
          {filter.label}
          <span className="text-small opacity-80">{counts[filter.key]}</span>
        </Button>
      ))}
    </div>
  );
}
