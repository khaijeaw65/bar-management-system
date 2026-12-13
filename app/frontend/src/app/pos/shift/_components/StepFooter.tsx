import { Button } from "@heroui/react";
import { ArrowRight, ChevronLeft, Lock } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { FOOT_HINTS, NEXT_STEP, PREV_STEP, type StepNumber } from "../_lib/steps";

interface StepFooterProps {
  step: StepNumber;
  isPhone: boolean;
  isCloseDisabled: boolean;
  onStep: (step: StepNumber) => void;
  onClose: () => void;
}

// Footer: ย้อนกลับ · ถัดไป, ปิดกะ only on ④ (AC 10); a sticky bottom bar on a phone.
export function StepFooter({ step, isPhone, isCloseDisabled, onStep, onClose }: Readonly<StepFooterProps>) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 border-t border-line-hairline px-5 py-3",
        isPhone ? "sticky bottom-0 z-10 -mx-5 -mb-5 gap-2 rounded-b-card bg-surface-overlay px-4" : "-mx-5 -mb-5 mt-auto rounded-b-card bg-surface-card",
      )}
    >
      <span className={cn("min-w-0 flex-1 truncate text-text-faint", isPhone ? "text-label" : "text-small")}>{isPhone ? `ขั้น ${step} / 4` : `ขั้น ${step} / 4 · ${FOOT_HINTS[step]}`}</span>
      {step > 1 ? (
        <Button variant="secondary" size={isPhone ? "sm" : "md"} onPress={() => onStep(PREV_STEP[step])}>
          <ChevronLeft aria-hidden size={16} />
          ย้อนกลับ
        </Button>
      ) : null}
      {step < 4 ? (
        <Button size={isPhone ? "sm" : "md"} onPress={() => onStep(NEXT_STEP[step])}>
          ถัดไป
          <ArrowRight aria-hidden size={16} />
        </Button>
      ) : (
        <Button size={isPhone ? "sm" : "md"} isDisabled={isCloseDisabled} onPress={onClose}>
          <Lock aria-hidden size={16} />
          ปิดกะ
        </Button>
      )}
    </div>
  );
}
