import type { Event } from "@bar/contracts";
import { buttonVariants } from "@heroui/react";
import { Ticket } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

// BRIEF-147 P-8: opens the event's ticket report.
export function TicketReportButton({ event }: Readonly<{ event: Event }>) {
  return (
    <Link
      href={`/pos/reservations/events/${event.id}/tickets` as Route}
      aria-label={`รายงานตั๋ว ${event.title}`}
      className={cn(buttonVariants({ variant: "ghost", isIconOnly: true }), "size-11 shrink-0")}
    >
      <Ticket aria-hidden size={18} />
    </Link>
  );
}
