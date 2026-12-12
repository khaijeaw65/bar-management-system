"use client";

import { useState } from "react";
import { countByFilter, filterStock, type StockFilter } from "../_lib/filter";
import { useStockItems } from "./useStockItems";

export function useStockList() {
  const items = useStockItems();
  const [filter, setFilter] = useState<StockFilter>("all");
  const [query, setQuery] = useState("");
  const all = items.data ?? [];

  return {
    items,
    filter,
    setFilter,
    query,
    setQuery,
    counts: countByFilter(all),
    visible: filterStock(all, filter, query),
  };
}
