import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** The board's `.info` line: a small icon and muted text (dialogs and page notes). */
export function InfoLine({ icon: Icon, children }: Readonly<{ icon: LucideIcon; children: ReactNode }>) {
  return (
    <p className="flex items-start gap-2 text-small text-text-muted">
      <Icon aria-hidden size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
