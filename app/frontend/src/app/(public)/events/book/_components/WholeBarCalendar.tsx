"use client";

import { Button } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/components/ui/LoadError";
import { ApiError } from "@/lib/api/errors";
import { useWholeBarMonth } from "../../_hooks/usePublicSite";
import { addMonths, monthLabel } from "../../_lib/bangkok";
import { calendarMonth, horizonMonth } from "../../_lib/calendar";
import { CalendarGrid } from "./CalendarGrid";

interface WholeBarCalendarProps {
  today: string;
  horizonMonths: number;
  selected: string | null;
  error?: string;
  onPick: (date: string) => void;
}

/** P-8: one month at a time from this month to the horizon month, each read once (cached). */
export function WholeBarCalendar({ today, horizonMonths, selected, error, onPick }: Readonly<WholeBarCalendarProps>) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const availability = useWholeBarMonth(month);
  const calendar = calendarMonth({ month, today, closedDates: availability.data?.closedDates ?? [], horizonMonths });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Button isIconOnly variant="ghost" aria-label="เดือนก่อน" isDisabled={!calendar.canPrev} onPress={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft aria-hidden className="size-5" />
        </Button>
        <p className="text-subhead text-text-body">{calendar.title}</p>
        <Button isIconOnly variant="ghost" aria-label="เดือนถัดไป" isDisabled={!calendar.canNext} onPress={() => setMonth(addMonths(month, 1))}>
          <ChevronRight aria-hidden className="size-5" />
        </Button>
      </div>
      {availability.isError ? <MonthError error={availability.error} horizonMonths={horizonMonths} today={today} retry={() => void availability.refetch()} /> : null}
      <CalendarGrid cells={calendar.cells} selected={selected} isLoading={!availability.data} onPick={onPick} />
      <p className="text-small text-text-muted">{calendar.hint}</p>
      {error ? <p className="text-small text-text-danger">{error}</p> : null}
    </div>
  );
}

function MonthError({ error, horizonMonths, today, retry }: Readonly<{ error: unknown; horizonMonths: number; today: string; retry: () => void }>) {
  if (error instanceof ApiError && error.code === "RESERVATION_NOT_OPEN") {
    return (
      <LoadError
        title="ยังไม่เปิดรับจองวันนั้น"
        description={`รับจองล่วงหน้าได้ถึงสิ้นเดือน ${monthLabel(horizonMonth(today, horizonMonths))} — เลือกวันอื่น`}
      />
    );
  }
  return <LoadError onRetry={retry} />;
}
