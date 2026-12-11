"use client";

import type { PurchaseOrderList, PurchaseOrderStatus } from "@bar/contracts";
import { Button } from "@heroui/react";

const CHIPS: ReadonlyArray<{ status: PurchaseOrderStatus | null; label: string; count: keyof PurchaseOrderList["counts"] }> = [
  { status: null, label: "ทั้งหมด", count: "all" },
  { status: "draft", label: "ร่าง", count: "draft" },
  { status: "sent", label: "ส่งแล้ว", count: "sent" },
  { status: "received", label: "รับแล้ว", count: "received" },
  { status: "closed_short", label: "รับไม่ครบ", count: "closed_short" },
  { status: "cancelled", label: "ยกเลิก", count: "cancelled" },
];

interface StatusChipsProps {
  status: PurchaseOrderStatus | null;
  counts: PurchaseOrderList["counts"] | null;
  onChoose: (status: PurchaseOrderStatus | null) => void;
}

// P-4: single-select chips with counts (board PL.filters + รับไม่ครบ, P-12).
export function StatusChips({ status, counts, onChoose }: Readonly<StatusChipsProps>) {
  return (
    <div role="group" aria-label="สถานะใบสั่งซื้อ" className="flex flex-wrap gap-1.5">
      {CHIPS.map((chip) => {
        const pressed = chip.status === status;
        return (
          <Button key={chip.label} size="sm" variant={pressed ? "primary" : "secondary"} aria-pressed={pressed} onPress={() => onChoose(chip.status)}>
            {chip.label}
            {counts ? <span className="text-small tabular-nums opacity-80">{counts[chip.count]}</span> : null}
          </Button>
        );
      })}
    </div>
  );
}
