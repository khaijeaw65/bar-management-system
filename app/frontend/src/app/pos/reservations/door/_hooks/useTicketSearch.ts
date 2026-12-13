"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { searchTickets } from "@/lib/api/ticket-door";

const DEBOUNCE_MS = 300;
const MIN_LENGTH = 2;

// P-6: at 2 characters or more, 300 ms after the typing stops.
export function useTicketSearch(eventId: string | undefined, term: string) {
  const [settled, setSettled] = useState(term);
  useEffect(() => {
    // A field cleared or cut short forgets the last term at once, so the next one never re-sends it.
    const timer = setTimeout(() => setSettled(term), term.trim().length < MIN_LENGTH ? 0 : DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term]);

  const q = settled.trim();
  // Short input hides the old rows in the same render, before the timer has run.
  const active = eventId !== undefined && term.trim().length >= MIN_LENGTH && q.length >= MIN_LENGTH;
  const query = useQuery({
    queryKey: ["tickets", "search", eventId, q],
    queryFn: active ? () => searchTickets(eventId, q) : skipToken,
    retry: false,
  });

  return { q, active, query };
}
