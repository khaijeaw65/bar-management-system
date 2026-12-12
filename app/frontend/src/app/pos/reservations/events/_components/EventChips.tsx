import type { Event } from "@bar/contracts";
import { Button } from "@heroui/react";
import { EVENT_FILTERS, filterEvents, type EventFilter } from "../_lib/filter";

interface EventChipsProps {
  events: Event[];
  now: number;
  filter: EventFilter;
  onChoose: (filter: EventFilter) => void;
}

export function EventChips({ events, now, filter, onChoose }: Readonly<EventChipsProps>) {
  return (
    <div role="group" aria-label="ตัวกรองอีเวนต์" className="flex flex-wrap gap-1.5">
      {EVENT_FILTERS.map((chip) => {
        const pressed = chip.id === filter;
        return (
          <Button key={chip.id} size="sm" variant={pressed ? "primary" : "secondary"} aria-pressed={pressed} onPress={() => onChoose(chip.id)}>
            {chip.label}
            <span className="text-small tabular-nums opacity-80">{filterEvents(events, chip.id, now).length}</span>
          </Button>
        );
      })}
    </div>
  );
}
