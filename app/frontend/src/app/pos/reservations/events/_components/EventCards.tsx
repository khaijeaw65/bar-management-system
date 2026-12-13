import type { Event } from "@bar/contracts";
import { canReport, canTicketReport, isEditable, kindBadge, statusBadge, subLine } from "../_lib/row";
import { formatWhen } from "../_lib/when";
import { EditButton } from "./EditButton";
import { EventBadge } from "./EventBadge";
import { ReportButton } from "./ReportButton";
import { TicketReportButton } from "./TicketReportButton";

// cms·19: the same rows as cards on a phone.
export function EventCards({ events, now, onEdit }: Readonly<{ events: Event[]; now: number; onEdit: (event: Event) => void }>) {
  return (
    <ul aria-label="อีเวนต์" className="flex flex-col gap-2">
      {events.map((event) => (
        <li key={event.id} className="flex min-w-0 flex-col gap-1.5 rounded-card bg-surface-card p-3">
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-28 flex-1">
              <div className="text-small tabular-nums text-text-muted">{formatWhen(event.startsAt)}</div>
              <div className="font-semibold break-words">{event.title}</div>
              <div className="text-small break-words text-text-muted">{subLine(event)}</div>
            </div>
            {/* Three buttons drop under the title on a phone instead of squeezing it. */}
            <div className="ml-auto flex gap-2">
              {canReport(event, now) ? <ReportButton event={event} /> : null}
              {canTicketReport(event) ? <TicketReportButton event={event} /> : null}
              {isEditable(event, now) ? <EditButton event={event} onEdit={onEdit} /> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <EventBadge badge={{ label: event.categoryName === null ? "—" : event.categoryName, tone: "neutral" }} />
            <EventBadge badge={kindBadge(event)} />
            <EventBadge dot badge={statusBadge(event, now)} />
          </div>
        </li>
      ))}
    </ul>
  );
}
