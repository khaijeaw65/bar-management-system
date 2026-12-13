"use client";

import type { PublicEvent } from "@bar/contracts";
import { useCheckIn } from "../_hooks/useCheckIn";
import { CodeCard } from "./CodeCard";
import type { DoorMode } from "./ModeSwitch";

interface DoorDeskProps {
  event: PublicEvent | undefined;
  mode: DoorMode;
  hint: string;
  onMode: (mode: DoorMode) => void;
}

// One event's working state: the screen keys this by event id, so changing the event starts clean (P-3),
// while switching mode keeps the result, the typed code and the search term (P-6).
export function DoorDesk({ event, mode, hint, onMode }: Readonly<DoorDeskProps>) {
  const checkIn = useCheckIn(event);
  if (mode === "search") return null;
  return <CodeCard checkIn={checkIn} disabled={event === undefined} hint={hint} onSearch={() => onMode("search")} />;
}
