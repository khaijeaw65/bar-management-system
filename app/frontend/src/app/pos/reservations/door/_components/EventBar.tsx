"use client";

import type { PublicEvent } from "@bar/contracts";
import { Label, ListBox, Select } from "@heroui/react";
import { skipToken, useQuery } from "@tanstack/react-query";
import { getDoorSummary } from "@/lib/api/ticket-door";
import { eventLabel } from "../_lib/picker";

interface EventBarProps {
  events: PublicEvent[];
  eventId: string | undefined;
  onChoose: (id: string) => void;
}

/** P-4: "เข้างาน / ขาย"; "—" until it is known, and when it cannot be read. */
function Counter({ eventId }: Readonly<{ eventId: string | undefined }>) {
  const summary = useQuery({
    queryKey: ["tickets", "door-summary", eventId],
    queryFn: eventId === undefined ? skipToken : () => getDoorSummary(eventId),
    retry: false,
  });
  const value = summary.data && !summary.isError ? `${summary.data.checkedIn} / ${summary.data.sold}` : "—";
  return (
    <div role="group" aria-label="เข้างาน / ขาย" className="ml-auto flex flex-col items-end gap-0.5">
      <span className="text-small text-text-muted">เข้างาน / ขาย</span>
      <b className="text-title tabular-nums">{value}</b>
    </div>
  );
}

export function EventBar({ events, eventId, onChoose }: Readonly<EventBarProps>) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <Select
        className="max-w-90 min-w-0 flex-1 basis-55"
        selectedKey={eventId ?? null}
        isDisabled={events.length === 0}
        onSelectionChange={(key) => key !== null && onChoose(String(key))}
      >
        <Label>งานวันนี้</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {events.map((event) => (
              <ListBox.Item key={event.id} id={event.id} textValue={eventLabel(event)}>
                {eventLabel(event)}
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
      <Counter eventId={eventId} />
    </div>
  );
}
