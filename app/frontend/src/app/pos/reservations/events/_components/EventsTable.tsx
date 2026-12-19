import type { Event } from "@bar/contracts";
import { cn } from "@/lib/utils/cn";
import { canReport, canTicketReport, isEditable, kindBadge, statusBadge, subLine } from "../_lib/row";
import { formatWhen } from "../_lib/when";
import { EditButton } from "./EditButton";
import { EventBadge } from "./EventBadge";
import { ReportButton } from "./ReportButton";
import { TicketReportButton } from "./TicketReportButton";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line-hairline px-3 py-2 align-middle";

interface EventRowsProps {
  events: Event[];
  now: number;
  onEdit: (event: Event) => void;
}

// cms·1 / ·16: fixed layout so long titles truncate at 1024.
export function EventsTable({ events, now, onEdit }: Readonly<EventRowsProps>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="อีเวนต์" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(head, "w-40")}>วัน · เวลา</th>
            <th scope="col" className={head}>อีเวนต์</th>
            <th scope="col" className={cn(head, "w-52")}>หมวด · ชนิด</th>
            <th scope="col" className={cn(head, "w-36")}>สถานะ</th>
            <th scope="col" className={cn(head, "w-40")}><span className="sr-only">ทำรายการ</span></th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id}>
              <td className={cn(cell, "text-small tabular-nums")}>{formatWhen(event.startsAt)}</td>
              <td className={cell}>
                <div className="truncate font-semibold">{event.title}</div>
                <div className="truncate text-small text-text-muted">{subLine(event)}</div>
              </td>
              <td className={cell}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <EventBadge badge={{ label: event.categoryName === null ? "—" : event.categoryName, tone: "neutral" }} />
                  <EventBadge badge={kindBadge(event)} />
                </div>
              </td>
              <td className={cell}><EventBadge dot badge={statusBadge(event, now)} /></td>
              <td className={cell}>
                <div className="flex items-center justify-end">
                  {canReport(event, now) ? <ReportButton event={event} /> : null}
                  {canTicketReport(event) ? <TicketReportButton event={event} /> : null}
                  {isEditable(event, now) ? <EditButton event={event} onEdit={onEdit} /> : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
