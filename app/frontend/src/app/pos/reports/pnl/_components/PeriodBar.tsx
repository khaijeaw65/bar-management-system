"use client";

import { Button, Chip, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import type { ReactNode } from "react";
import { compareBadge, currentDate, JUMP_LABEL, UNITS, type PeriodChoice } from "../_lib/period";
import { PeriodStepper } from "./PeriodStepper";

interface PeriodBarProps {
  choice: PeriodChoice;
  today: string;
  time: string;
  onChange: (choice: PeriodChoice) => void;
  action?: ReactNode;
}

// P-1 · P-10: วัน · เดือน · ปี, prev / picker / next, the jump button and what the period is compared with.
export function PeriodBar({ choice, today, time, onChange, action }: Readonly<PeriodBarProps>) {
  const running = choice.date === currentDate(choice.period, today);
  const jump = JUMP_LABEL[choice.period];
  const chooseUnit = (key: string) => {
    const unit = UNITS.find((entry) => entry.value === key);
    if (unit) onChange({ period: unit.value, date: currentDate(unit.value, today) });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleButtonGroup
        aria-label="ช่วงเวลา"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[choice.period]}
        onSelectionChange={(keys) => keys.forEach((key) => chooseUnit(String(key)))}
      >
        {UNITS.map((unit) => (
          <ToggleButton key={unit.value} id={unit.value}>
            {unit.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <PeriodStepper choice={choice} today={today} onChange={onChange} />
      {running ? <Chip size="sm" variant="soft" color="warning">{`${jump}ยังไม่สิ้นสุด`}</Chip> : null}
      <Button variant="secondary" isDisabled={running} onPress={() => onChange({ period: choice.period, date: currentDate(choice.period, today) })}>
        {jump}
      </Button>
      <Chip size="sm" variant="soft">{compareBadge(choice, today, time)}</Chip>
      {action ? <div className="ml-auto">{action}</div> : null}
    </div>
  );
}
