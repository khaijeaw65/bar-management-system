import type { PublicEvent } from "@bar/contracts";
import { buttonVariants, Chip } from "@heroui/react";
import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { eventDateLine, saleLine } from "../_lib/event-lines";

export function EventCard({ event, now }: Readonly<{ event: PublicEvent; now: Date }>) {
  return (
    <article aria-label={event.title} className="flex h-full flex-col overflow-hidden rounded-card border border-line-hairline bg-surface-card">
      <Poster event={event} />
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-small text-text-muted">
          {eventDateLine(event.startsAt)}
          {event.categoryName ? ` · ${event.categoryName}` : null}
        </p>
        <h3 className="text-subhead text-text-body">{event.title}</h3>
        {event.performer ? <p className="text-small text-text-muted">{event.performer}</p> : null}
        {event.sale ? <SaleRow event={event} sale={event.sale} now={now} /> : null}
      </div>
    </article>
  );
}

/** A 4:5 poster, else the category colour with the title (board `fallback`). */
function Poster({ event }: Readonly<{ event: PublicEvent }>) {
  if (event.posterUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL (P-1)
    return <img src={event.posterUrl} alt={event.title} className="aspect-4/5 w-full object-cover" />;
  }
  return (
    <div className="flex aspect-4/5 w-full items-end bg-accent-soft p-4">
      <span className="text-heading text-text-accent">{event.title}</span>
    </div>
  );
}

function SaleRow({ event, sale, now }: Readonly<{ event: PublicEvent; sale: NonNullable<PublicEvent["sale"]>; now: Date }>) {
  const line = saleLine(sale, now);
  if (line.soldOut) return <p className="mt-auto pt-2 text-body-strong text-text-faint">ขายหมดแล้ว</p>;
  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
      <div className="flex flex-col gap-1">
        <span className="text-body-strong text-text-accent tabular-nums">{line.text}</span>
        {line.earlyBird ? <Chip size="sm" variant="soft" color="accent">ราคา early bird</Chip> : null}
      </div>
      <Link href={`/events/${event.id}/tickets` as Route} className={cn(buttonVariants({ variant: "primary", size: "sm" }), "min-h-11")}>
        ซื้อตั๋ว
      </Link>
    </div>
  );
}
