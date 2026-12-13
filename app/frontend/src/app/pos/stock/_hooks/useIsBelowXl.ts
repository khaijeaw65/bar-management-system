"use client";

import { useSyncExternalStore } from "react";

// BRIEF-126 P-4: below xl (1280 px) the manager table drops two columns and puts them under the name. A JS check
// rather than a hidden span, so the line is not in the DOM at all on a wide desk.
const QUERY = "(max-width: 1279px)";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useIsBelowXl(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
