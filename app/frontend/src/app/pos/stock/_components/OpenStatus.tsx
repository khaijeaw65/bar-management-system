import { ProgressBar } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import type { OpenState } from "../_lib/open-copy";

const TONE: Record<OpenState["tone"], string> = {
  muted: "text-text-muted",
  faint: "text-text-faint",
  warning: "text-warning-fg",
  danger: "text-text-danger",
};

/** ภาชนะที่เปิดอยู่: how much of the open container is sold (P-9), or why there is none (AC 8). */
export function OpenStatus({ name, state }: Readonly<{ name: string; state: OpenState }>) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {state.barPct === null ? null : (
        <ProgressBar.Root
          aria-label={`ขายไปจากภาชนะที่เปิดอยู่ของ ${name}`}
          value={state.barPct}
          size="sm"
          color={state.tone === "warning" ? "warning" : "accent"}
          className="max-w-65"
        >
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar.Root>
      )}
      <span className={cn("text-small tabular-nums", TONE[state.tone])}>{state.text}</span>
    </div>
  );
}
