import { cn } from "@/lib/utils/cn";
import type { Badge, Tone } from "../_lib/row";

const TONES: Record<Tone, string> = {
  neutral: "bg-status-neutral-bg text-status-neutral-fg",
  accent: "bg-accent-soft text-text-accent",
  success: "bg-success-bg text-success-fg",
  info: "bg-info-bg text-info-fg",
  muted: "bg-status-void-bg text-status-void-fg",
};

export function EventBadge({ badge, dot }: Readonly<{ badge: Badge; dot?: boolean }>) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label whitespace-nowrap", TONES[badge.tone])}>
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {badge.label}
    </span>
  );
}
