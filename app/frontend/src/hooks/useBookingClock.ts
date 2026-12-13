"use client";

import { useEffect, useState } from "react";

const TICK_MS = 30_000;

// BRIEF-116 P-7: warnings re-read the browser clock every 30 s (the events list's useNow ticks each minute).
export function useBookingClock(): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  return now;
}
