import type { StockStatus } from "@bar/contracts";
import { STATUS_WORDS } from "@/lib/stock/quantity";
import { cn } from "@/lib/utils/cn";

const TONES: Record<StockStatus, string> = {
  ok: "bg-status-neutral-bg text-status-neutral-fg",
  low: "bg-warning-bg text-warning-fg",
  out: "bg-danger-bg text-danger-fg",
};

// Never colour only: the word is always there (ui.md CD-16 user-mindset).
export function StockStatusBadge({ status }: Readonly<{ status: StockStatus }>) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label", TONES[status])}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {STATUS_WORDS[status]}
    </span>
  );
}
