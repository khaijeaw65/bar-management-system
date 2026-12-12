import { BellRing, ClockAlert } from "lucide-react";
import { WARNING_LABEL, type Warning } from "@/lib/reservations/warning";
import { cn } from "@/lib/utils/cn";

// BRIEF-116 P-7: soon = warning + bell, late = danger + clock-alert (board block W). Rows, drawer and floor tiles share it.
export function WarningBadge({ warning }: Readonly<{ warning: Warning }>) {
  const Icon = warning === "late" ? ClockAlert : BellRing;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-label whitespace-nowrap",
        warning === "late" ? "bg-danger-bg text-danger-fg" : "bg-warning-bg text-warning-fg",
      )}
    >
      <Icon aria-hidden size={14} />
      {WARNING_LABEL[warning]}
    </span>
  );
}

/** The left accent of a warned row or tile. */
export function warningAccent(warning: Warning | null): string {
  if (warning === "late") return "border-l-4 border-l-danger-fg";
  if (warning === "soon") return "border-l-4 border-l-warning-fg";
  return "";
}
