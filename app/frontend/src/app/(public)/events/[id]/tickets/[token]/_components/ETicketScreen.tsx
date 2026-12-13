"use client";

import type { PublicETicket } from "@bar/contracts";
import { useQuery } from "@tanstack/react-query";
import { Smartphone } from "lucide-react";
import { LoadError } from "@/components/ui/LoadError";
import { ApiError } from "@/lib/api/errors";
import { getETicket } from "@/lib/api/public";
import { PublicNotFound } from "../../../../_components/PublicNotFound";
import { usePublicVenue } from "../../../../_hooks/usePublicSite";
import { TicketLoading } from "../../_components/TicketLoading";
import { eventStartLine } from "../../_lib/ticket-sale";
import { TicketCard } from "./TicketCard";

/** P-9: the page the guest keeps. The token in the URL is the only key to it. */
export function ETicketScreen({ token }: Readonly<{ token: string }>) {
  const ticket = useQuery({ queryKey: ["public", "ticket", token], queryFn: () => getETicket(token), retry: false });
  const venue = usePublicVenue();

  // A failed re-read keeps the tickets on screen: the guest may be at the door with no signal.
  if (ticket.data) return <ETicket purchase={ticket.data} venueName={venue.data?.name ?? null} />;
  if (ticket.isPending) return <TicketLoading />;
  if (ticket.error instanceof ApiError && ticket.error.status === 404) return <PublicNotFound />;
  return <LoadError title="โหลดไม่สำเร็จ" onRetry={() => void ticket.refetch()} />;
}

function ETicket({ purchase, venueName }: Readonly<{ purchase: PublicETicket; venueName: string | null }>) {
  const { event, buyerName, tickets } = purchase;
  const when = eventStartLine(event.startsAt);
  return (
    <div className="mx-auto flex w-full max-w-180 flex-col gap-4">
      <header className="flex flex-col gap-1 rounded-card border border-line-hairline bg-surface-card p-4">
        <p className="text-small text-text-muted">ตั๋วอิเล็กทรอนิกส์ · {buyerName}</p>
        <h1 className="text-title text-text-body">{event.title}</h1>
        <p className="text-small text-text-muted">{venueName === null ? when : `${when} · ${venueName}`}</p>
      </header>
      <p className="flex items-start gap-2 text-small text-text-muted">
        <Smartphone aria-hidden className="size-4 shrink-0" />
        <span>ตั๋วแต่ละใบมี QR + รหัส 6 ตัวของตัวเอง · เก็บลิงก์นี้ไว้</span>
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {tickets.map((ticket, index) => (
          <TicketCard key={ticket.shortCode} ticket={ticket} position={index + 1} total={tickets.length} />
        ))}
      </div>
    </div>
  );
}
