import { cn } from "@/lib/utils/cn";
import type { Tone } from "../_lib/labels";

const TONES: Record<Tone, string> = {
  neutral: "bg-status-neutral-bg text-status-neutral-fg",
  accent: "bg-accent-soft text-text-accent",
  success: "bg-success-bg text-success-fg",
  warning: "bg-warning-bg text-warning-fg",
  danger: "bg-danger-bg text-danger-fg",
  muted: "bg-status-void-bg text-status-void-fg",
};

// Status is never colour only: every badge carries its word (ui.md standard questions).
export function ToneBadge({ tone, label }: Readonly<{ tone: Tone; label: string }>) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label whitespace-nowrap", TONES[tone])}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
