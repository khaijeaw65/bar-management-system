"use client";

import type { CurrentShift } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { useState } from "react";
import { CURRENT_SHIFT_KEY } from "@/lib/api/shifts";
import { useCurrentShift } from "../_hooks/useCurrentShift";
import { useNow } from "../_hooks/useNow";
import { CloseStepper } from "./CloseStepper";
import { NoShiftState } from "./NoShiftState";
import { StepperSkeleton } from "./StepperSkeleton";

// /pos/shift: no shift → open (AC 3–5) · open shift → the close stepper (AC 6–14).
// A write answered NO_OPEN_SHIFT freezes the last figures (·14) until the manager goes back to the open page.
export function ShiftScreen() {
  const now = useNow();
  const client = useQueryClient();
  const [frozen, setFrozen] = useState<CurrentShift | null>(null);
  const shift = useCurrentShift(frozen === null);

  // The cache still holds the pre-close shift: clear it first so the stale stepper never shows again.
  const backToOpen = async () => {
    client.setQueryData(CURRENT_SHIFT_KEY, null);
    setFrozen(null);
    await client.invalidateQueries({ queryKey: CURRENT_SHIFT_KEY });
  };

  if (frozen === null && shift.isPending) return <StepperSkeleton />;
  if (frozen === null && shift.isError) return <LoadError onRetry={() => void shift.refetch()} />;
  const current = frozen ?? shift.data;
  if (!current) return <NoShiftState now={now} />;
  // One element in one place, so freezing keeps the step and the ③ ticks (same type, same key).
  return (
    <CloseStepper
      key={current.shift.id}
      current={current}
      now={now}
      closedElsewhere={frozen !== null}
      onClosedElsewhere={() => setFrozen(current)}
      onBackToOpen={backToOpen}
    />
  );
}

function LoadError({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Alert status="danger" className="w-full">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>โหลดข้อมูลกะไม่สำเร็จ</Alert.Title>
          <Alert.Description>ตรวจการเชื่อมต่อแล้วลองอีกครั้ง</Alert.Description>
        </Alert.Content>
      </Alert>
      <Button variant="secondary" onPress={onRetry}>
        <RotateCw aria-hidden size={16} />
        ลองอีกครั้ง
      </Button>
    </div>
  );
}
