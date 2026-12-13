import type { PublicEvent } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { formatTHB } from "@/lib/utils/format";
import { eventWhenLine, type SeatPrice } from "../_lib/ticket-sale";

interface EventSummaryProps {
  event: PublicEvent;
  venueName: string | null;
  seatsLeft: number;
  /** The last refusal said fewer seats are left than asked. */
  runningShort: boolean;
  price: SeatPrice;
}

/** The event card above the form (board `isBuy`, first card). */
export function EventSummary({ event, venueName, seatsLeft, runningShort, price }: Readonly<EventSummaryProps>) {
  const soldOut = seatsLeft === 0;
  const color = soldOut ? "danger" : runningShort ? "warning" : "success";
  const about = [event.performer, event.description].filter((part) => part !== null).join(" · ");
  return (
    <article aria-label={event.title} className="flex flex-col gap-2 rounded-card border border-line-hairline bg-surface-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-small text-text-muted">{eventWhenLine(event, venueName)}</span>
        <Chip size="sm" variant="soft" color={color}>
          {soldOut ? "ตั๋วหมด" : `เหลือ ${seatsLeft} ใบ`}
        </Chip>
      </div>
      <h1 className="text-heading text-text-body">{event.title}</h1>
      {about ? <p className="text-body text-text-muted">{about}</p> : null}
      <p className="flex flex-wrap items-baseline gap-2">
        <span className="text-title text-text-body tabular-nums">{formatTHB(price.unit)}</span>
        <span className="text-small text-text-muted">{price.note}</span>
      </p>
    </article>
  );
}
