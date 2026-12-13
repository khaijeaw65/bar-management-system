import type { HoldLine } from "../_lib/ticket-report";

export function HoldsCard({ lines }: Readonly<{ lines: HoldLine[] }>) {
  return (
    <section aria-label="การถือที่ + สลิป" className="flex w-full shrink-0 flex-col gap-2 rounded-card bg-surface-card p-4 lg:w-80 wide:w-100">
      <h2 className="flex items-baseline gap-2 text-subhead">
        การถือที่ + สลิป
        <small className="text-small font-normal text-text-muted">ทั้งงาน</small>
      </h2>
      <ul>
        {lines.map((line) => (
          <li key={line.label} className="flex justify-between gap-3 border-t border-line-hairline py-1.5">
            <span className="min-w-0">{line.label}</span>
            <span className="shrink-0 tabular-nums">{line.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
