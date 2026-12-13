"use client";

import type { PublicEvent } from "@bar/contracts";
import { useState } from "react";
import { useCheckIn } from "../_hooks/useCheckIn";
import { CodeCard } from "./CodeCard";
import type { DoorMode } from "./ModeSwitch";
import { SearchCard } from "./SearchCard";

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
  const [term, setTerm] = useState("");

  if (mode === "search") {
    return (
      <SearchCard
        eventId={event?.id}
        term={term}
        pending={checkIn.pending}
        onTerm={setTerm}
        onCheckIn={(code) => {
          onMode("code");
          checkIn.submit(code);
        }}
      />
    );
  }
  // ค้นชื่อแทน starts a new search; the mode switch keeps the last one.
  const searchInstead = () => {
    setTerm("");
    onMode("search");
  };
  return <CodeCard checkIn={checkIn} disabled={event === undefined} hint={hint} onSearch={searchInstead} />;
}
