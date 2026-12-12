"use client";

import { useSyncExternalStore } from "react";

// A CSS media query read in JS, for layouts whose structure (not only style) changes — e.g. a table becoming cards.
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Below 640 px: phone cards, sheets and an icon-only booking counter (BRIEF-116 AC 18, P-7). */
export const PHONE_QUERY = "(max-width: 639px)";
