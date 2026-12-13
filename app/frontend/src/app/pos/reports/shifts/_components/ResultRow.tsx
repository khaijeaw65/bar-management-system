import type { LucideIcon } from "lucide-react";

// One ผลตอนปิดกะ line: icon tile, bold title, optional muted sub-line.
export function ResultRow({ icon: Icon, title, sub }: Readonly<{ icon: LucideIcon; title: string; sub: string | null }>) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-btn bg-surface-raised text-text-muted">
        <Icon aria-hidden size={16} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <b>{title}</b>
        {sub ? <span className="text-small text-text-faint">{sub}</span> : null}
      </div>
    </div>
  );
}
