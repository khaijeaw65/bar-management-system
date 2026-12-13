"use client";

import { useState, type UIEvent } from "react";

/** "1 / 3" for a horizontal swipe row: the item nearest the row's left edge. */
export function useSwipeIndex(count: number) {
  const [index, setIndex] = useState(1);
  const onScroll = (event: UIEvent<HTMLElement>) => {
    const row = event.currentTarget;
    const step = row.scrollWidth / Math.max(count, 1);
    setIndex(Math.min(count, Math.round(row.scrollLeft / step) + 1));
  };
  return { index, onScroll };
}
