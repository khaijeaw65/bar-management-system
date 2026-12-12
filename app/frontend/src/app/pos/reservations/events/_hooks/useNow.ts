"use client";

import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;

// P-2: the browser clock, read again each minute so an open page moves an event to จบแล้ว.
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);

  return now;
}
