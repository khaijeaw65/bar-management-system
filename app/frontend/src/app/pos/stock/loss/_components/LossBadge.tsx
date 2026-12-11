import { cn } from "@/lib/utils/cn";
import type { BadgeTone } from "../_lib/loss-copy";

const TONES: Record<BadgeTone, string> = {
  danger: "bg-danger-bg text-danger-fg",
  warning: "bg-warning-bg text-warning-fg",
  neutral: "bg-status-neutral-bg text-status-neutral-fg",
};

// Status is never colour only: every badge carries its word (ui.md CD-17 standard questions).
export function LossBadge({ tone, label }: Readonly<{ tone: BadgeTone; label: string }>) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label whitespace-nowrap", TONES[tone])}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
