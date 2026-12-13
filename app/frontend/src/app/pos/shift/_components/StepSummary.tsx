import type { CurrentShift } from "@bar/contracts";
import { Button } from "@heroui/react";
import { CircleCheck, Package, Receipt, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { openLines, summaryLines, type OpenLine, type RestockSummary, type StepNumber } from "../_lib/steps";

interface StepSummaryProps {
  current: CurrentShift;
  restock: RestockSummary;
  showHint: boolean;
  onGo: (step: StepNumber) => void;
}

const LINE_ICON: Record<OpenLine["key"], LucideIcon> = { unchecked: TriangleAlert, restock: Package, tabs: Receipt };

function OpenItem({ line, onGo }: Readonly<{ line: OpenLine; onGo: (step: StepNumber) => void }>) {
  const Icon = LINE_ICON[line.key];
  const goTo = line.goTo;
  return (
    <div className={cn("flex items-start gap-2 rounded-btn px-3 py-2.5 text-small", line.key === "tabs" ? "bg-surface-raised text-text-muted" : "bg-warning-bg text-warning-fg")}>
      <Icon aria-hidden size={16} className="mt-0.5 shrink-0" />
      <span className="min-w-0 flex-1">{line.text}</span>
      {goTo ? (
        <Button variant="ghost" size="sm" className="h-auto min-h-0 p-0 text-text-accent" onPress={() => onGo(goTo)}>
          {`ไปขั้น ${goTo}`}
        </Button>
      ) : null}
    </div>
  );
}

// ④ summary + what is still open (never blocks the close, AC 11). No staff check-out row (P-6).
export function StepSummary({ current, restock, showHint, onGo }: Readonly<StepSummaryProps>) {
  const lines = openLines(current, restock);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
        <dl className="flex flex-col">
          {summaryLines(current, restock).map((line) => (
            <div key={line.label} className="flex items-baseline justify-between gap-2.5 border-t border-line-hairline py-1.5">
              <dt className={cn("text-body-md", line.alert ? "text-text-danger" : "text-text-body")}>{line.label}</dt>
              <dd className={cn("text-body-strong tabular-nums", line.alert ? "text-text-danger" : "text-text-body")}>{line.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2.5">
          {lines.length > 0 ? <span className="text-label text-text-muted">ยังค้างอยู่ (ไม่ขวางการปิด)</span> : null}
          {lines.map((line) => (
            <OpenItem key={line.key} line={line} onGo={onGo} />
          ))}
          {lines.length === 0 ? (
            <div className="flex items-start gap-2 rounded-btn bg-surface-raised px-3 py-2.5 text-small text-text-muted">
              <CircleCheck aria-hidden size={16} className="mt-0.5 shrink-0" />
              <span>ทุกขั้นตรวจครบ — ปิดกะได้</span>
            </div>
          ) : null}
        </div>
      </div>
      {showHint ? <span className="text-small text-text-faint">ปิดแล้วสรุปแก้ไม่ได้ · ยังไม่ตรวจและบิลค้างไม่ขวางการปิด</span> : null}
    </div>
  );
}
