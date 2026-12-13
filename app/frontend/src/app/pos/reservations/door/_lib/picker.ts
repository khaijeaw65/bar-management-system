import type { PublicEvent } from "@bar/contracts";
import { formatDay } from "../../events/_lib/when";

// P-3: the events the door can pick, and the one it opens on.
export function doorEvents(events: PublicEvent[]): PublicEvent[] {
  return events
    .filter((event) => event.kind === "ticketed")
    .toSorted((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export function isRunning(event: PublicEvent, now: number): boolean {
  return Date.parse(event.startsAt) <= now && now < Date.parse(event.endsAt);
}

/** The asked-for event, else the running one, else the next to start. `events` comes from `doorEvents`. */
export function pickEvent(events: PublicEvent[], requestedId: string | null, now: number): PublicEvent | undefined {
  return (
    events.find((event) => event.id === requestedId) ??
    events.find((event) => isRunning(event, now)) ??
    events.find((event) => Date.parse(event.startsAt) > now) ??
    events[0]
  );
}

export function eventLabel(event: PublicEvent): string {
  return `${event.title} · ${formatDay(event.startsAt)}`;
}
