import type { VenueHours } from "@bar/contracts";
import { cn } from "@/lib/utils/cn";
import { hoursRows, listedHours, todayLine } from "../_lib/hours";

const HEADING_ID = "public-hours-heading";

/** The week's hours beside the contact card; a venue that set none says so instead of seven "ปิด" rows. */
export function HoursCard({ hours, now }: Readonly<{ hours: VenueHours | null; now: Date }>) {
  const listed = listedHours(hours);
  return (
    <section
      aria-labelledby={HEADING_ID}
      className="flex flex-col gap-2 rounded-card border border-line-hairline bg-surface-card p-4 lg:w-80 lg:shrink-0"
    >
      <h3 id={HEADING_ID} className="text-subhead text-text-body">
        เวลาเปิด
      </h3>
      {listed ? <Week hours={listed} now={now} /> : <p className="text-body text-text-muted">ยังไม่ได้ตั้งเวลาเปิด</p>}
    </section>
  );
}

function Week({ hours, now }: Readonly<{ hours: VenueHours; now: Date }>) {
  return (
    <>
      <p className="text-small text-text-muted">{todayLine(hours, now)}</p>
      <ul className="flex flex-col divide-y divide-line-hairline">
        {hoursRows(hours, now).map((row) => (
          <li
            key={row.label}
            aria-current={row.isToday ? "date" : undefined}
            className={cn("flex justify-between py-1.5 text-body", row.isToday ? "font-bold text-text-body" : "font-normal text-text-muted")}
          >
            <span>{row.label}</span>
            <span className={cn("tabular-nums", row.closed && "text-text-faint")}>{row.text}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
