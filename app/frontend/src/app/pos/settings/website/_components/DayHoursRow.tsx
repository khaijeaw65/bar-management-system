"use client";

import type { VenueHoursDay } from "@bar/contracts";
import { Label, Switch, TimeField } from "@heroui/react";
import { Time } from "@internationalized/date";

function toTime(value: string): Time {
  const [hours = 0, minutes = 0] = value.split(":").map(Number);
  return new Time(hours, minutes);
}

const clock = (time: Time) => `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`;

function ClockField({ label, value, isDisabled, onChange }: Readonly<{ label: string; value: string; isDisabled: boolean; onChange: (value: string) => void }>) {
  return (
    <TimeField aria-label={label} value={toTime(value)} hourCycle={24} isDisabled={isDisabled} onChange={(time) => time && onChange(clock(time))}>
      <TimeField.Group>
        <TimeField.Input>{(segment) => <TimeField.Segment segment={segment} />}</TimeField.Input>
      </TimeField.Group>
    </TimeField>
  );
}

// HeroUI's track sits outside the <label>, so a track click toggles nothing (MenuSwitch, BRIEF-041 Rev 2): turn it into
// the toggle here. The board shows only the day; "เปิด" is for screen readers.
function DaySwitch({ label, isOpen, onChange }: Readonly<{ label: string; isOpen: boolean; onChange: (open: boolean) => void }>) {
  return (
    <div
      role="presentation"
      onClick={(event) => {
        if ((event.target as Element).closest('[data-slot="switch-control"]') !== null) onChange(!isOpen);
      }}
    >
      <Switch className="flex-row items-center gap-2" isSelected={isOpen} onChange={onChange}>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Switch.Content>
          <Label className="w-8">
            <span className="sr-only">เปิด </span>
            {label}
          </Label>
        </Switch.Content>
      </Switch>
    </div>
  );
}

// P-7: off keeps the times, so switching a day back on restores them.
export function DayHoursRow({ label, day, onChange }: Readonly<{ label: string; day: VenueHoursDay; onChange: (day: VenueHoursDay) => void }>) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DaySwitch label={label} isOpen={!day.closed} onChange={(open) => onChange({ ...day, closed: !open })} />
      {day.closed ? <span className="text-text-muted">ปิด</span> : null}
      <div className="flex items-center gap-2">
        <ClockField label={`เวลาเปิด ${label}`} value={day.open} isDisabled={day.closed} onChange={(open) => onChange({ ...day, open })} />
        <span aria-hidden className="text-text-muted">–</span>
        <ClockField label={`เวลาปิด ${label}`} value={day.close} isDisabled={day.closed} onChange={(close) => onChange({ ...day, close })} />
      </div>
    </div>
  );
}
