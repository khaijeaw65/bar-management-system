"use client";

import type { ReceiptList } from "@bar/contracts";
import { Button } from "@heroui/react";
import type { ReceiptFilter } from "../_hooks/useReceiptList";

const CHIPS: ReadonlyArray<{ filter: ReceiptFilter; label: string; count: keyof ReceiptList["counts"] | null }> = [
  { filter: "all", label: "ทั้งหมด", count: "all" },
  { filter: "unpaid", label: "ค้างจ่าย", count: "unpaid" },
  { filter: "overdue", label: "เลยกำหนด", count: "overdue" },
  { filter: "paid", label: "จ่ายแล้ว", count: null },
];

interface ReceiptChipsProps {
  filter: ReceiptFilter;
  counts: ReceiptList["counts"] | null;
  onChoose: (filter: ReceiptFilter) => void;
}

// P-11: single-select chips; จ่ายแล้ว has no count (the API has none).
export function ReceiptChips({ filter, counts, onChoose }: Readonly<ReceiptChipsProps>) {
  return (
    <div role="group" aria-label="สถานะการจ่าย" className="flex flex-wrap gap-1.5">
      {CHIPS.map((chip) => {
        const pressed = chip.filter === filter;
        return (
          <Button key={chip.filter} size="sm" variant={pressed ? "primary" : "secondary"} aria-pressed={pressed} onPress={() => onChoose(chip.filter)}>
            {chip.label}
            {counts && chip.count ? <span className="text-small tabular-nums opacity-80">{counts[chip.count]}</span> : null}
          </Button>
        );
      })}
    </div>
  );
}
