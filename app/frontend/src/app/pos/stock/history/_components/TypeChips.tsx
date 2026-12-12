import type { InvTxType } from "@bar/contracts";
import { Button } from "@heroui/react";
import { TYPE_CHIPS } from "../_lib/history-copy";

// P-9: single-select type chips (the PeriodChips pattern: aria-pressed buttons in a named group).
export function TypeChips({ type, onType }: Readonly<{ type: InvTxType | null; onType: (type: InvTxType | null) => void }>) {
  return (
    <div role="group" aria-label="ประเภท" className="flex flex-wrap gap-2">
      {TYPE_CHIPS.map((chip) => (
        <Button
          key={chip.label}
          size="sm"
          variant={chip.type === type ? "primary" : "secondary"}
          aria-pressed={chip.type === type}
          onPress={() => onType(chip.type)}
        >
          {chip.label}
        </Button>
      ))}
    </div>
  );
}
