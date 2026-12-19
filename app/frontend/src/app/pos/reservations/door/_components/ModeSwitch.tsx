"use client";

import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

export type DoorMode = "code" | "search";

const MODES: ReadonlyArray<{ id: DoorMode; label: string }> = [
  { id: "code", label: "ตรวจรหัส" },
  { id: "search", label: "ค้นชื่อ / เบอร์" },
];

export function ModeSwitch({ mode, onChange }: Readonly<{ mode: DoorMode; onChange: (mode: DoorMode) => void }>) {
  return (
    <ToggleButtonGroup
      aria-label="วิธีตรวจ"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[mode]}
      onSelectionChange={(keys) => {
        const chosen = MODES.find((entry) => keys.has(entry.id));
        if (chosen) onChange(chosen.id);
      }}
      className="self-start"
    >
      {MODES.map((entry) => (
        <ToggleButton key={entry.id} id={entry.id}>
          {entry.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
