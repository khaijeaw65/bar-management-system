"use client";

import { useSyncExternalStore } from "react";

// BRIEF-106 AC 10: below md (768 px) the stock screens switch to cards and short tab labels. A JS check rather than
// CSS because the tab labels themselves change, not only their layout.
const QUERY = "(max-width: 767px)";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
