"use client";

import { CalendarX2 } from "lucide-react";
import { usePrivateNights } from "../_hooks/usePublicSite";
import { privateBanner } from "../_lib/banner";

export function PrivateBanner({ today, horizonMonths }: Readonly<{ today: string; horizonMonths: number }>) {
  const banner = privateBanner(usePrivateNights(today, horizonMonths), today);
  if (banner === null) return null;
  return (
    <div className="flex items-start gap-3 rounded-card border border-line-accent bg-accent-soft p-3">
      <CalendarX2 aria-hidden className="mt-0.5 size-5 shrink-0 text-text-accent" />
      <div className="flex flex-col gap-0.5">
        <p className="text-body-strong text-text-body">{banner.title}</p>
        <p className="text-small text-text-muted">{banner.body}</p>
      </div>
    </div>
  );
}
