"use client";

import { useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { useDoorPicker } from "../_hooks/useDoorPicker";
import { DoorDesk } from "./DoorDesk";
import { DoorHeader } from "./DoorHeader";
import { EventBar } from "./EventBar";
import { ModeSwitch, type DoorMode } from "./ModeSwitch";

const SCAN_HINT = "สแกนผ่านแอปพนักงาน · หน้านี้สำหรับพิมพ์รหัสหรือค้นชื่อ";
const NO_EVENTS = "ยังไม่มีอีเวนต์ขายตั๋วที่ตรวจได้";

// The POS door (door·1–10): the fallback when the staff app cannot scan.
export function DoorScreen() {
  const { list, events, event, running, choose } = useDoorPicker();
  const [mode, setMode] = useState<DoorMode>("code");

  return (
    <>
      <DoorHeader running={running ? event : undefined} />
      <div className="mx-auto flex w-full max-w-180 flex-col gap-3.5">
        <EventBar events={events} eventId={event?.id} onChoose={choose} />
        <ModeSwitch mode={mode} onChange={setMode} />
        {list.isError ? (
          <LoadError onRetry={() => void list.refetch()} />
        ) : (
          <DoorDesk key={event?.id ?? "none"} event={event} mode={mode} hint={list.isSuccess && !event ? NO_EVENTS : SCAN_HINT} onMode={setMode} />
        )}
      </div>
    </>
  );
}
