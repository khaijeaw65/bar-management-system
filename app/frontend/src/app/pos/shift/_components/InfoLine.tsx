import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface InfoLineProps {
  icon: LucideIcon;
  text: string;
  tone?: "neutral" | "warning";
}

// The board's `.info` line: icon + small muted text on a raised surface (warning lines on the warning surface).
export function InfoLine({ icon: Icon, text, tone = "neutral" }: Readonly<InfoLineProps>) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-btn px-3 py-2.5 text-small",
        tone === "warning" ? "bg-warning-bg text-warning-fg" : "bg-surface-raised text-text-muted",
      )}
    >
      <Icon aria-hidden size={16} className="mt-0.5 shrink-0" />
      <span className="min-w-0 flex-1">{text}</span>
    </div>
  );
}
