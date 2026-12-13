"use client";

import { useEffect, useState } from "react";

const TICK_MS = 30_000;

/** Now, re-read every 30 s so the elapsed badge and the window line keep up without a refetch. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
