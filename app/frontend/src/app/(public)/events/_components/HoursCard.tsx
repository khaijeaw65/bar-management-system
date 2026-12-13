import type { VenueHours } from "@bar/contracts";
import { cn } from "@/lib/utils/cn";
import { hoursRows } from "../_lib/hours";

const HEADING_ID = "public-hours-heading";

export function HoursCard({ hours, now }: Readonly<{ hours: VenueHours; now: Date }>) {
  const rows = hoursRows(hours, now);
  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-3 md:max-w-sm">
      <h2 id={HEADING_ID} className="text-title text-text-body">
        เวลาเปิด
      </h2>
      <ul className="flex flex-col gap-1 rounded-card border border-line-hairline bg-surface-card p-4">
        {rows.map((row) => (
          <li
            key={row.label}
            aria-current={row.isToday ? "date" : undefined}
            className={cn("flex justify-between text-body", row.isToday ? "font-bold text-text-body" : "font-normal text-text-muted")}
          >
            <span>{row.label}</span>
            <span className={cn("tabular-nums", row.closed && "text-text-faint")}>{row.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
