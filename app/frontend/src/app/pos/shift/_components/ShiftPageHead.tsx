import type { Shift } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { elapsedSince, shiftClock, shiftLabel } from "../_lib/shift-format";

interface ShiftPageHeadProps {
  shift: Shift;
  now: number;
  closedElsewhere: boolean;
}

// AC 7 (PS1, PG2): the title names the shift by its open time; the sub-line carries the business date and the opener.
export function ShiftPageHead({ shift, now, closedElsewhere }: Readonly<ShiftPageHeadProps>) {
  return (
    <header className="flex flex-col items-start gap-2 border-b border-line-hairline pb-3 sm:flex-row sm:items-center">
      <div className="flex w-full min-w-0 flex-1 flex-col gap-0.5">
        <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-faint">
          กะ › ปิดกะ
        </nav>
        <h1 className="truncate text-title">{closedElsewhere ? "ปิดกะ" : `ปิดกะ · กะ ${shiftClock(shift)}`}</h1>
        <p className="truncate text-small text-text-muted">{`${shiftLabel(shift)} · เปิดโดย ${shift.openedByName}`}</p>
      </div>
      {closedElsewhere ? null : (
        <Chip size="sm" variant="soft" color="success" className="shrink-0">
          {`เปิดอยู่ ${elapsedSince(shift.openedAt, now)}`}
        </Chip>
      )}
    </header>
  );
}
