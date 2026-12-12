import type { Warning } from "@/lib/reservations/warning";
import { cn } from "@/lib/utils/cn";

/** The left accent of a warned tile or card (board block W), drawn over the edge so it never shifts the content. */
export function AccentBar({ warning }: Readonly<{ warning: Warning | null }>) {
  if (!warning) return null;
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute inset-y-0 left-0 w-1 rounded-l-card", warning === "late" ? "bg-danger-fg" : "bg-warning-fg")}
    />
  );
}
