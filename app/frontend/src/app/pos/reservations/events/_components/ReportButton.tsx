import type { Event } from "@bar/contracts";
import { buttonVariants } from "@heroui/react";
import { ChartColumn } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

// P-1 (BRIEF-115): opens the event's night report.
export function ReportButton({ event }: Readonly<{ event: Event }>) {
  return (
    <Link
      href={`/pos/reservations/events/${event.id}/report` as Route}
      aria-label={`รายงาน ${event.title}`}
      className={cn(buttonVariants({ variant: "ghost", isIconOnly: true }), "size-11 shrink-0")}
    >
      <ChartColumn aria-hidden size={18} />
    </Link>
  );
}
