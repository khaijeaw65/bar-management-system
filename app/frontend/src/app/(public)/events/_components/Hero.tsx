import type { PublicVenue } from "@bar/contracts";
import { buttonVariants } from "@heroui/react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { openNowLine } from "../_lib/hours";

export function Hero({ venue, now }: Readonly<{ venue: PublicVenue; now: Date }>) {
  const openLine = venue.hours ? openNowLine(venue.hours, now) : null;
  return (
    <section className="relative flex min-h-80 flex-col justify-end overflow-hidden rounded-card-lg bg-surface-raised md:min-h-96">
      {venue.coverPhotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL (P-1)
        <img src={venue.coverPhotoUrl} alt="รูปปก" className="absolute inset-0 size-full object-cover" />
      ) : null}
      <div className="relative flex flex-col gap-2 bg-linear-to-t from-scrim to-transparent p-5 pt-16 md:p-8 md:pt-24">
        {openLine ? (
          <span className="w-fit rounded-pill bg-surface-overlay px-3 py-1 text-small text-text-body">{openLine}</span>
        ) : null}
        <h1 className="text-display uppercase text-text-body">{venue.name}</h1>
        {venue.tagline ? <p className="text-body-md text-text-body">{venue.tagline}</p> : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href="/events/book/table" className={cn(buttonVariants({ variant: "primary" }), "min-h-11")}>
            จองโต๊ะ
          </Link>
          <a href="#events" className={cn(buttonVariants({ variant: "secondary" }), "min-h-11")}>
            ดูอีเวนต์
          </a>
        </div>
      </div>
    </section>
  );
}
