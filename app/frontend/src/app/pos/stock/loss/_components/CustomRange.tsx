"use client";

import { DateField, DateRangePicker, FieldError, Label, RangeCalendar } from "@heroui/react";
import { parseDate } from "@internationalized/date";
import { useState } from "react";
import { I18nProvider } from "react-aria-components";
import { rangeError } from "../_lib/loss-period";

// P-6: two dates as the reports picker (PeriodSelect); an invalid range shows its message and is never requested.
export function CustomRange({
  range,
  today,
  onRange,
}: Readonly<{ range: { from: string; to: string }; today: string; onRange: (range: { from: string; to: string }) => void }>) {
  const [error, setError] = useState<string | null>(null);

  // en-GB = day/month/year with Gregorian years; th-TH would switch the picker to Buddhist years.
  return (
    <I18nProvider locale="en-GB">
      <DateRangePicker
        aria-label="ช่วงวันที่"
        className="max-w-80"
        defaultValue={{ start: parseDate(range.from), end: parseDate(range.to) }}
        maxValue={parseDate(today)}
        isInvalid={error !== null}
        onChange={(value) => {
          if (!value) return;
          const next = { from: value.start.toString(), to: value.end.toString() };
          const problem = rangeError(next.from, next.to);
          setError(problem);
          if (problem === null) onRange(next);
        }}
      >
        <Label className="sr-only">ช่วงวันที่</Label>
        <DateField.Group>
          <DateField.Input slot="start">{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
          <DateRangePicker.RangeSeparator />
          <DateField.Input slot="end">{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
          <DateField.Suffix>
            <DateRangePicker.Trigger aria-label="เลือกช่วงวันที่">
              <DateRangePicker.TriggerIndicator />
            </DateRangePicker.Trigger>
          </DateField.Suffix>
        </DateField.Group>
        {error ? <FieldError>{error}</FieldError> : null}
        <RangePopover />
      </DateRangePicker>
    </I18nProvider>
  );
}

function RangePopover() {
  return (
    <DateRangePicker.Popover>
      <RangeCalendar aria-label="ช่วงวันที่">
        <RangeCalendar.Header>
          <RangeCalendar.Heading />
          <RangeCalendar.NavButton slot="previous" />
          <RangeCalendar.NavButton slot="next" />
        </RangeCalendar.Header>
        <RangeCalendar.Grid>
          <RangeCalendar.GridHeader>{(day) => <RangeCalendar.HeaderCell>{day}</RangeCalendar.HeaderCell>}</RangeCalendar.GridHeader>
          <RangeCalendar.GridBody>{(date) => <RangeCalendar.Cell date={date} />}</RangeCalendar.GridBody>
        </RangeCalendar.Grid>
      </RangeCalendar>
    </DateRangePicker.Popover>
  );
}
