"use client";

import { Button } from "@heroui/react";
import { PERIOD_LABELS, type LossPeriod } from "../_lib/loss-period";
import { CustomRange } from "./CustomRange";

interface PeriodChipsProps {
  period: LossPeriod;
  range: { from: string; to: string };
  today: string;
  flaggedCount: number | null;
  onChoose: (kind: "7d" | "month") => void;
  onCustom: (range: { from: string; to: string }) => void;
  onToggleFlagged: () => void;
}

// P-6: the period chips are single-select; ต้องดู is a filter on top of the period (ui.md CD-17 standard questions).
export function PeriodChips({ period, range, today, flaggedCount, onChoose, onCustom, onToggleFlagged }: Readonly<PeriodChipsProps>) {
  const chip = (pressed: boolean) => ({ size: "sm" as const, variant: pressed ? ("primary" as const) : ("secondary" as const), "aria-pressed": pressed });

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="ช่วงเวลา" className="flex flex-wrap gap-2">
        <Button {...chip(period.kind === "7d")} onPress={() => onChoose("7d")}>
          {PERIOD_LABELS["7d"]}
        </Button>
        <Button {...chip(period.kind === "month")} onPress={() => onChoose("month")}>
          {PERIOD_LABELS.month}
        </Button>
        <Button {...chip(period.kind === "custom")} onPress={() => onCustom(range)}>
          {PERIOD_LABELS.custom}
        </Button>
        <Button {...chip(period.flagged)} onPress={onToggleFlagged}>
          ต้องดู
          {flaggedCount === null ? null : <span className="text-small opacity-80">{flaggedCount}</span>}
        </Button>
      </div>
      {period.kind === "custom" ? <CustomRange range={range} today={today} onRange={onCustom} /> : null}
    </div>
  );
}
