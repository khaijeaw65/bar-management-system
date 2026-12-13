"use client";

import type { PublicEvent } from "@bar/contracts";
import { Skeleton } from "@heroui/react";
import { LoadError } from "@/components/ui/LoadError";
import { usePublicEvents } from "../_hooks/usePublicSite";
import { useSwipeIndex } from "../_hooks/useSwipeIndex";
import { EventCard } from "./EventCard";

const HEADING_ID = "public-events-heading";

export function EventsSection({ lineOaUrl, now }: Readonly<{ lineOaUrl: string | null; now: Date }>) {
  const events = usePublicEvents();
  return (
    <section id="events" aria-labelledby={HEADING_ID} className="flex scroll-mt-20 flex-col gap-3">
      <h2 id={HEADING_ID} className="text-title text-text-body">
        คืนนี้ & อีเวนต์ที่จะมาถึง
      </h2>
      {events.isError ? <LoadError onRetry={() => void events.refetch()} /> : null}
      {events.isPending ? <Skeleton className="h-72 w-full rounded-card" /> : null}
      {events.data?.length === 0 ? <NoEvents lineOaUrl={lineOaUrl} /> : null}
      {events.data && events.data.length > 0 ? <EventRow events={events.data} now={now} /> : null}
    </section>
  );
}

function NoEvents({ lineOaUrl }: Readonly<{ lineOaUrl: string | null }>) {
  return (
    <p className="rounded-card border border-line-hairline bg-surface-card p-4 text-body text-text-muted">
      ยังไม่มีอีเวนต์ที่ประกาศ — ติดตามได้ทาง{" "}
      {lineOaUrl ? (
        <a href={lineOaUrl} target="_blank" rel="noreferrer" className="text-text-accent underline">
          LINE
        </a>
      ) : (
        "LINE"
      )}
    </p>
  );
}

/** Cards side by side on a wide screen; a swipe row with a position hint on a phone (board `PH.swipe`). */
function EventRow({ events, now }: Readonly<{ events: PublicEvent[]; now: Date }>) {
  const swipe = useSwipeIndex(events.length);
  return (
    <>
      <ul
        onScroll={swipe.onScroll}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0"
      >
        {events.map((event) => (
          <li key={event.id} className="w-64 shrink-0 snap-start md:w-auto">
            <EventCard event={event} now={now} />
          </li>
        ))}
      </ul>
      <p className="text-small text-text-faint md:hidden">
        ปัดดูอีเวนต์ถัดไป · {swipe.index} / {events.length}
      </p>
    </>
  );
}
