import { cn } from "@/lib/utils/cn";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

/** Also used by the money badge when it is a button (BRIEF-136 P-2: same tone and text). */
export const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-status-neutral-bg text-status-neutral-fg",
  accent: "bg-accent-soft text-text-accent",
  success: "bg-success-bg text-success-fg",
  warning: "bg-warning-bg text-warning-fg",
  danger: "bg-danger-bg text-danger-fg",
  info: "bg-info-bg text-info-fg",
};

export function BookingBadge({ tone, dot, children }: Readonly<{ tone: BadgeTone; dot?: boolean; children: string }>) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label whitespace-nowrap", BADGE_TONES[tone])}>
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
