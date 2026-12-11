"use client";

import type { InventoryItem } from "@bar/contracts";
import { useState } from "react";
import { draftOfItem, emptyStockDraft, isStockDirty, type StockDraft } from "../_lib/draft";

export function useStockDraft(item: InventoryItem | undefined) {
  const [base] = useState(() => (item ? draftOfItem(item) : emptyStockDraft()));
  const [draft, setDraft] = useState(base);

  return {
    base,
    draft,
    dirty: isStockDirty(base, draft),
    patch: (changes: Partial<StockDraft>) => setDraft((current) => ({ ...current, ...changes })),
  };
}
