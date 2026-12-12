import type { Event } from "@bar/contracts";

// P-2: the three chips over one `GET /events` answer, filtered on the browser clock.
const RECENT_MS = 7 * 86_400_000;

export type EventFilter = "upcoming" | "draft" | "ended";

export const EVENT_FILTERS: ReadonlyArray<{ id: EventFilter; label: string }> = [
  { id: "upcoming", label: "กำลังจะมา + จบล่าสุด" },
  { id: "draft", label: "ร่าง" },
  { id: "ended", label: "จบแล้ว" },
];

export const hasEnded = (event: Event, now: number) => Date.parse(event.endsAt) < now;

/** Start order, ties by id. */
const byStart = (direction: 1 | -1) => (left: Event, right: Event) =>
  direction * (Date.parse(left.startsAt) - Date.parse(right.startsAt)) || left.id.localeCompare(right.id);

export function filterEvents(events: Event[], filter: EventFilter, now: number): Event[] {
  if (filter === "draft") return events.filter((event) => event.status === "draft").sort(byStart(1));
  if (filter === "ended") {
    return events
      .filter((event) => event.status !== "draft" && (event.status === "cancelled" || hasEnded(event, now)))
      .sort(byStart(-1));
  }
  const recent = events.filter((event) => event.status === "published" && Date.parse(event.endsAt) >= now - RECENT_MS);
  return [
    ...recent.filter((event) => !hasEnded(event, now)).sort(byStart(1)),
    ...recent.filter((event) => hasEnded(event, now)).sort(byStart(-1)),
  ];
}
