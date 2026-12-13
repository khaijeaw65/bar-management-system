"use client";

import type { StockListItem } from "@bar/contracts";
import { useQuery } from "@tanstack/react-query";
import { useReducer } from "react";
import { getInventoryItems } from "@/lib/api/inventory";
import { lowItems, searchItems } from "../_lib/restock";
import type { RestockSummary } from "../_lib/steps";

// ③ state for this page load (P-9): ticks, ids already sent, items added through the search. A reload starts unsent.
interface RestockState {
  ticked: string[];
  sent: string[];
  added: string[];
  query: string;
}

type RestockAction =
  | { kind: "toggle"; id: string; on: boolean }
  | { kind: "add"; id: string }
  | { kind: "sent"; ids: string[] }
  | { kind: "query"; value: string };

const EMPTY: RestockState = { ticked: [], sent: [], added: [], query: "" };

function reduce(state: RestockState, action: RestockAction): RestockState {
  if (action.kind === "toggle") {
    const rest = state.ticked.filter((id) => id !== action.id);
    return { ...state, ticked: action.on ? [...rest, action.id] : rest };
  }
  if (action.kind === "add") return { ...state, added: [...state.added, action.id], ticked: [...state.ticked, action.id], query: "" };
  if (action.kind === "sent") {
    return { ...state, sent: [...new Set([...state.sent, ...action.ids])], ticked: state.ticked.filter((id) => !action.ids.includes(id)) };
  }
  return { ...state, query: action.value };
}

export function useRestock() {
  const items = useQuery({ queryKey: ["inventory", "items"], queryFn: getInventoryItems, retry: false });
  const [state, dispatch] = useReducer(reduce, EMPTY);
  // Not loaded yet (or failed) = no rows to show; the ③ card shows the loading / error state itself.
  const all: StockListItem[] = items.isSuccess ? items.data : [];
  const low = lowItems(all);
  const extra = state.added.flatMap((id) => all.filter((item) => item.id === id));
  const rows: StockListItem[] = [...low, ...extra];
  const shown = new Set(rows.map((item) => item.id));
  // Rows in screen order, so the send body follows what the manager sees.
  const toSend = rows.filter((item) => state.ticked.includes(item.id) && !state.sent.includes(item.id));
  const summary: RestockSummary = { low: items.isSuccess ? low.length : null, ticked: toSend.length, sent: state.sent.length };

  return {
    items,
    rows,
    results: searchItems(all, state.query, shown),
    query: state.query,
    summary,
    toSend,
    isTicked: (id: string) => state.ticked.includes(id) || state.sent.includes(id),
    isSent: (id: string) => state.sent.includes(id),
    toggle: (id: string, on: boolean) => dispatch({ kind: "toggle", id, on }),
    add: (id: string) => dispatch({ kind: "add", id }),
    markSent: (ids: string[]) => dispatch({ kind: "sent", ids }),
    setQuery: (value: string) => dispatch({ kind: "query", value }),
  };
}

export type Restock = ReturnType<typeof useRestock>;
