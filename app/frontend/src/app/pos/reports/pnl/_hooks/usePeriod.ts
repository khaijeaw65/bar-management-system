"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatInstantClock } from "@/lib/utils/business-date";
import { choosePeriod, periodQuery, type PeriodChoice } from "../_lib/period";
import { useFinanceMonth } from "./useFinanceMonth";

/** P-8: the period of P&L and กำไรต่อเมนู lives in the URL; null until today's business date is known. */
export function usePeriod() {
  const { today } = useFinanceMonth();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  return {
    today,
    choice: today === null ? null : choosePeriod(new URLSearchParams(params.toString()), today),
    /** The page clock, "10:00", for a running day. */
    time: formatInstantClock(new Date().toISOString()),
    setChoice: (next: PeriodChoice) => router.replace(`${pathname}?${periodQuery(next)}` as Route),
  };
}
