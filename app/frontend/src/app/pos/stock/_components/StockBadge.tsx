import { cn } from "@/lib/utils/cn";

export type BadgeTone = "danger" | "warning" | "neutral" | "success" | "info" | "new";

const TONES: Record<BadgeTone, string> = {
  danger: "bg-danger-bg text-danger-fg",
  warning: "bg-warning-bg text-warning-fg",
  neutral: "bg-status-neutral-bg text-status-neutral-fg",
  success: "bg-success-bg text-success-fg",
  info: "bg-info-bg text-info-fg",
  new: "bg-status-new-bg text-status-new-fg",
};

// Status is never colour only: every badge carries its word (ui.md CD-17 standard questions). Shared by the stock
// count sub-tabs (BRIEF-106 loss, BRIEF-108 overrides / history).
export function StockBadge({ tone, label }: Readonly<{ tone: BadgeTone; label: string }>) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label whitespace-nowrap", TONES[tone])}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
