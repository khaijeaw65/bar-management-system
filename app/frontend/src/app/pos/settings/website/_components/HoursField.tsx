"use client";

import type { VenueHours } from "@bar/contracts";
import { WEEKDAYS } from "../_hooks/venue-draft";
import { DayHoursRow } from "./DayHoursRow";

export function HoursField({ hours, error, onChange }: Readonly<{ hours: VenueHours; error?: string; onChange: (hours: VenueHours) => void }>) {
  return (
    <div className="flex flex-col gap-3">
      {WEEKDAYS.map(({ key, label }) => (
        <DayHoursRow key={key} label={label} day={hours[key]} onChange={(day) => onChange({ ...hours, [key]: day })} />
      ))}
      {error ? (
        <p role="alert" className="text-small text-text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
