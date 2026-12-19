"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getPublicEvents } from "@/lib/api/public";
import { doorEvents, isRunning, pickEvent } from "../_lib/picker";

const MINUTE_MS = 60_000;

/** The clock, read again each minute: the default event and the running badge follow it. */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// P-3: the ticketed events from the public list (no permission needed), the choice kept in `?event=`.
export function useDoorPicker() {
  const list = useQuery({ queryKey: ["public", "events"], queryFn: getPublicEvents, retry: false });
  const router = useRouter();
  const requestedId = useSearchParams().get("event");
  const now = useMinuteClock();
  const events = list.data ? doorEvents(list.data) : [];
  const event = pickEvent(events, requestedId, now);

  return {
    list,
    events,
    event,
    running: event !== undefined && isRunning(event, now),
    choose: (id: string) => router.replace(`/pos/reservations/door?event=${id}` as Route, { scroll: false }),
  };
}
