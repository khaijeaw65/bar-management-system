"use client";

import type { PnlPeriod } from "@bar/contracts";
import { Label, Switch } from "@heroui/react";

const BEFORE: Record<PnlPeriod, string> = { day: "สัปดาห์ก่อน", month: "เดือนก่อน", year: "ปีก่อน" };

interface CompareSwitchProps {
  period: PnlPeriod;
  selected: boolean;
  onChange: (selected: boolean) => void;
}

// AC 8: off by default, desktop only.
export function CompareSwitch({ period, selected, onChange }: Readonly<CompareSwitchProps>) {
  return (
    <div className="hidden md:block">
      <Switch className="flex-row items-center gap-2" isSelected={selected} onChange={onChange}>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Switch.Content>
          <Label className="text-small text-text-muted">{`แสดงยอด${BEFORE[period]}`}</Label>
        </Switch.Content>
      </Switch>
    </div>
  );
}
