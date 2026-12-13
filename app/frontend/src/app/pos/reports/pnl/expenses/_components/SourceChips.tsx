"use client";

import type { ExpenseRow, ExpenseSource } from "@bar/contracts";
import { Button } from "@heroui/react";
import { SOURCE_LABELS, SOURCES } from "../_lib/sources";

interface SourceChipsProps {
  rows: readonly ExpenseRow[];
  source: ExpenseSource | null;
  onChoose: (source: ExpenseSource | null) => void;
}

// AC 1: single-select chips with the month's counts per source (board EX.filters; StatusChips pattern).
export function SourceChips({ rows, source, onChoose }: Readonly<SourceChipsProps>) {
  const chips = [
    { key: null, label: "ทั้งหมด", count: rows.length },
    ...SOURCES.map((key) => ({ key, label: SOURCE_LABELS[key], count: rows.filter((row) => row.source === key).length })),
  ];
  return (
    <div role="group" aria-label="ที่มา" className="flex flex-wrap gap-1.5">
      {chips.map((chip) => {
        const pressed = chip.key === source;
        return (
          <Button key={chip.label} size="sm" variant={pressed ? "primary" : "secondary"} aria-pressed={pressed} onPress={() => onChoose(chip.key)}>
            {chip.label}
            <span className="text-small tabular-nums opacity-80">{chip.count}</span>
          </Button>
        );
      })}
    </div>
  );
}
