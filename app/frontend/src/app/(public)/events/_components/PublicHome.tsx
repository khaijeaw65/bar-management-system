"use client";

import { Skeleton } from "@heroui/react";
import { useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { usePublicVenue } from "../_hooks/usePublicSite";
import { bangkokMoment } from "../_lib/bangkok";
import { AboutSection } from "./AboutSection";
import { BookingCards } from "./BookingCards";
import { ContactSection } from "./ContactSection";
import { EventsSection } from "./EventsSection";
import { Hero } from "./Hero";
import { HoursCard } from "./HoursCard";
import { PrivateBanner } from "./PrivateBanner";

export function PublicHome() {
  const venue = usePublicVenue();
  // Read once on the client: the page renders its dated parts only after the venue arrives.
  const [now] = useState(() => new Date());

  if (venue.isError) return <LoadError onRetry={() => void venue.refetch()} />;
  if (venue.isPending) {
    return (
      <div aria-busy="true" aria-label="กำลังโหลดหน้าร้าน" className="flex flex-col gap-4">
        <Skeleton className="h-80 w-full rounded-card-lg" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    );
  }

  const data = venue.data;
  return (
    <>
      <PrivateBanner today={bangkokMoment(now).date} horizonMonths={data.bookingHorizonMonths} />
      <Hero venue={data} now={now} />
      <EventsSection lineOaUrl={data.lineOaUrl} now={now} />
      <AboutSection aboutText={data.aboutText} photos={data.photos} />
      <BookingCards horizonMonths={data.bookingHorizonMonths} />
      <ContactSection venue={data} />
      {data.hours ? <HoursCard hours={data.hours} now={now} /> : null}
    </>
  );
}
