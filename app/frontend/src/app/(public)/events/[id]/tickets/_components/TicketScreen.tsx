"use client";

import type { TicketHold } from "@bar/contracts";
import { useState, useSyncExternalStore } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { PublicNotFound } from "../../../_components/PublicNotFound";
import { usePublicEvents, usePublicVenue } from "../../../_hooks/usePublicSite";
import { dropHold, readHold, saveHold } from "../_lib/hold-storage";
import { buyView } from "../_lib/ticket-sale";
import { BuyStep } from "./BuyStep";
import { PayStep } from "./PayStep";
import { TicketLoading } from "./TicketLoading";

const neverChanges = () => () => undefined;

/** P-1: one page, two steps. The kept hold is read only in the browser, so the first render is the spinner. */
export function TicketScreen({ eventId }: Readonly<{ eventId: string }>) {
  const inBrowser = useSyncExternalStore(neverChanges, () => true, () => false);
  return (
    <div className="mx-auto flex w-full max-w-180 flex-col gap-4">
      {inBrowser ? <TicketFlow key={eventId} eventId={eventId} /> : <TicketLoading />}
    </div>
  );
}

function TicketFlow({ eventId }: Readonly<{ eventId: string }>) {
  const events = usePublicEvents();
  const venue = usePublicVenue();
  const [hold, setHold] = useState<TicketHold | null>(() => readHold(eventId, Date.now()));
  const [openedAt] = useState(() => Date.now());

  // A failed re-read keeps the last list: a guest back from the bank app must not lose the QR.
  if (!events.data) {
    if (!events.isError) return <TicketLoading />;
    return <LoadError title="โหลดไม่สำเร็จ" onRetry={() => void events.refetch()} />;
  }
  const event = events.data.find((candidate) => candidate.id === eventId);
  const view = buyView(event, hold !== null, openedAt);
  if (view === "not_found" || !event?.sale) return <PublicNotFound />;

  const venueData = venue.data ?? null;
  if (hold) {
    const restart = () => {
      dropHold(eventId);
      setHold(null);
    };
    return <PayStep key={hold.id} hold={hold} venue={venueData} onRestart={restart} />;
  }
  const keep = (held: TicketHold) => {
    saveHold(held);
    setHold(held);
  };
  return <BuyStep event={event} sale={event.sale} venue={venueData} onHeld={keep} onReload={() => void events.refetch()} />;
}
