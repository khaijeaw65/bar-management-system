"use client";

import type { CurrentShift } from "@bar/contracts";
import { ArrowRight, RotateCw } from "lucide-react";
import { useState } from "react";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { formatInstantClock } from "@/lib/utils/business-date";
import { useRestock } from "../_hooks/useRestock";
import { useShiftWrites } from "../_hooks/useShiftWrites";
import { shiftClock } from "../_lib/shift-format";
import { confirmLines, STEP_TITLES, stepItems, uncheckedRows, type StepNumber } from "../_lib/steps";
import { CloseConfirmDialog } from "./CloseConfirmDialog";
import { ClosedElsewhereBody } from "./ClosedElsewhereBody";
import { PanelAlert } from "./PanelAlert";
import { ShiftPageHead } from "./ShiftPageHead";
import { StepFooter } from "./StepFooter";
import { StepManual } from "./StepManual";
import { StepMoney } from "./StepMoney";
import { StepRail } from "./StepRail";
import { StepRestock } from "./StepRestock";
import { StepSummary } from "./StepSummary";

interface CloseStepperProps {
  current: CurrentShift;
  now: number;
  closedElsewhere: boolean;
  onClosedElsewhere: () => void;
  onBackToOpen: () => Promise<void>;
}

// close · POS stepper (F1): one step per panel, steps never block; ④ closes the shift (AC 7–14).
export function CloseStepper({ current, now, closedElsewhere, onClosedElsewhere, onBackToOpen }: Readonly<CloseStepperProps>) {
  const [step, setStep] = useState<StepNumber>(1);
  const [confirming, setConfirming] = useState(false);
  const isPhone = useMedia(PHONE_QUERY);
  const restock = useRestock();
  const writes = useShiftWrites(onClosedElsewhere);
  const clock = shiftClock(current.shift);
  const windowLine = `${formatInstantClock(current.shift.windowStart)} → ตอนนี้ ${formatInstantClock(new Date(now).toISOString())}`;
  const subs: Record<StepNumber, string> = {
    1: windowLine,
    2: current.handConfirmed.length ? `${current.handConfirmed.length} รายการ · ยังไม่ตรวจ ${uncheckedRows(current).length}` : "ไม่มีรายการ",
    3: "ติ๊กรายการที่ต้องสั่ง แล้วกดส่ง",
    4: `กะ ${clock} → ตอนนี้ ${formatInstantClock(new Date(now).toISOString())}`,
  };

  const body = {
    1: <StepMoney current={current} />,
    2: <StepManual current={current} tickingId={writes.tickingId} isLocked={closedElsewhere} onTick={(row, on) => writes.tick({ row, on })} />,
    3: <StepRestock restock={restock} isSending={writes.isSending} isLocked={closedElsewhere} onSend={() => writes.send({ items: restock.toSend, onSent: restock.markSent })} />,
    4: <StepSummary current={current} restock={restock.summary} showHint={!closedElsewhere} onGo={setStep} />,
  }[step];

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <ShiftPageHead shift={current.shift} now={now} closedElsewhere={closedElsewhere} />
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-stretch">
        <StepRail items={stepItems(current, restock.summary, step)} isPhone={isPhone} onGo={setStep} />
        <section className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-card border border-line bg-surface-card p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-subhead">{STEP_TITLES[step]}</h2>
            <small className="text-small text-text-faint">{subs[step]}</small>
          </div>
          {closedElsewhere ? (
            <PanelAlert status="warning" title="กะนี้ถูกปิดแล้วจากอีกเครื่อง" body={<ClosedElsewhereBody />} action="ไปหน้าเปิดกะ" icon={ArrowRight} onAction={() => void onBackToOpen()} />
          ) : null}
          {step === 4 && writes.closeFailed && !closedElsewhere ? (
            <PanelAlert status="danger" title="ปิดกะไม่สำเร็จ — กะยังเปิดอยู่" body="ไม่มีข้อมูลถูกบันทึก ลองอีกครั้ง" action="ลองปิดอีกครั้ง" icon={RotateCw} isPending={writes.isClosing} onAction={() => writes.close(() => undefined)} />
          ) : null}
          {body}
          <StepFooter step={step} isPhone={isPhone} isCloseDisabled={closedElsewhere || writes.isClosing} onStep={setStep} onClose={() => setConfirming(true)} />
        </section>
      </div>
      {confirming ? (
        <CloseConfirmDialog
          clock={clock}
          lines={confirmLines(current, restock.summary)}
          isClosing={writes.isClosing}
          onConfirm={() => writes.close(() => setConfirming(false))}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </div>
  );
}
