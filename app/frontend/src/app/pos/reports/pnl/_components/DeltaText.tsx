import { cn } from "@/lib/utils/cn";
import type { Delta } from "../_lib/pnl-view";

const TONE_CLASS: Record<Delta["tone"], string> = {
  good: "text-success-fg",
  bad: "text-text-danger",
  flat: "text-text-faint",
};

export function DeltaText({ delta, className, children }: Readonly<{ delta: Delta; className?: string; children?: string }>) {
  return <span className={cn("tabular-nums", TONE_CLASS[delta.tone], className)}>{children ?? delta.text}</span>;
}
