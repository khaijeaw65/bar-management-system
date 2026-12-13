"use client";

import type { PublicEvent, PublicTicketSale, PublicVenue, TicketHold } from "@bar/contracts";
import { useRef, useState } from "react";
import type { TurnstileHandle } from "@/components/turnstile/TurnstileWidget";
import { useBuyTicket } from "../_hooks/useBuyTicket";
import { seatPrice } from "../_lib/ticket-sale";
import { BuyForm } from "./BuyForm";
import { EventSummary } from "./EventSummary";
import { NoticeAlert } from "./NoticeAlert";
import { SoldOut } from "./SoldOut";

interface BuyStepProps {
  event: PublicEvent;
  sale: PublicTicketSale;
  venue: PublicVenue | null;
  onHeld: (hold: TicketHold) => void;
  /** Reads the events again (the sold-out retry). */
  onReload: () => void;
}

/** Boards `isBuy`: the event, any refusal, then the form — or the sold-out block. */
export function BuyStep({ event, sale, venue, onHeld, onReload }: Readonly<BuyStepProps>) {
  const widget = useRef<TurnstileHandle>(null);
  const form = useBuyTicket({ eventId: event.id, sale, widget, onHeld });
  const [now] = useState(() => Date.now());
  const price = seatPrice(sale, now);
  const short = form.cap?.reason === "sold_out" ? form.cap.seats : null;
  const seatsLeft = short ?? sale.available;
  return (
    <>
      <EventSummary
        event={event}
        venueName={venue?.name ?? null}
        seatsLeft={seatsLeft}
        runningShort={short !== null}
        price={price}
      />
      {seatsLeft === 0 ? (
        <SoldOut
          onRetry={() => {
            form.clearRefusal();
            onReload();
          }}
        />
      ) : (
        <>
          {form.notice ? <NoticeAlert notice={form.notice} /> : null}
          <BuyForm form={form} sale={sale} unitPrice={price.unit} venue={venue} widget={widget} />
        </>
      )}
    </>
  );
}
