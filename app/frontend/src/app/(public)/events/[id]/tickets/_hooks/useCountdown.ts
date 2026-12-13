"use client";

import { useEffect, useState } from "react";
import { countdown, type Countdown } from "../_lib/countdown";

/** P-3: counts from the stored `expiresAt`, so a reload or a replayed hold never restarts it. */
export function useCountdown(expiresAt: string): Countdown {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  return countdown(expiresAt, now);
}
