"use client";

import { Button } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { periodOptions, UNIT_WORD, type PeriodChoice } from "../_lib/period";
import { FinanceSelect } from "./FinanceSelect";

interface PeriodStepperProps {
  choice: PeriodChoice;
  today: string;
  onChange: (choice: PeriodChoice) => void;
}

// P-7: one Select per kind; prev / next walk its options (newest first) and stop at both ends.
export function PeriodStepper({ choice, today, onChange }: Readonly<PeriodStepperProps>) {
  const { period, date } = choice;
  const word = UNIT_WORD[period];
  const options = periodOptions(period, today);
  const index = options.findIndex((option) => option.value === date);
  const pick = (next: string) => onChange({ period, date: next });
  const older = options[index + 1];
  const newer = options[index - 1];

  return (
    <div className="flex w-full items-center gap-1 sm:w-auto">
      <Button isIconOnly variant="ghost" aria-label={`${word}ก่อน`} isDisabled={!older} onPress={() => older && pick(older.value)}>
        <ChevronLeft aria-hidden size={18} />
      </Button>
      <FinanceSelect label={`เลือก${word}`} hideLabel value={date} options={options} className="min-w-0 flex-1 sm:w-48 sm:flex-none" onChange={pick} />
      <Button isIconOnly variant="ghost" aria-label={`${word}ถัดไป`} isDisabled={!newer} onPress={() => newer && pick(newer.value)}>
        <ChevronRight aria-hidden size={18} />
      </Button>
    </div>
  );
}
