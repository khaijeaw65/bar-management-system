import { useId, type ReactNode } from "react";

interface SummaryCardProps {
  title: string;
  small?: string;
  children: ReactNode;
}

// The board's `.card` with its `.ch` heading; a named region so each card reads as its own section.
export function SummaryCard({ title, small, children }: Readonly<SummaryCardProps>) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 rounded-card border border-line bg-surface-card p-4">
      <div className="flex min-w-0 flex-wrap items-baseline gap-2">
        <h2 id={headingId} className="text-subhead">
          {title}
        </h2>
        {small ? <small className="truncate text-small text-text-faint">{small}</small> : null}
      </div>
      {children}
    </section>
  );
}
