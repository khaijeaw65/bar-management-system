"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { lossListHref, periodSearch, readPeriod, type LossPeriod, type PeriodKind } from "../_lib/loss-period";

/**
 * P-6: the period is kept in the URL, so the detail link and back keep it. The screen holds it in state too: the URL
 * update runs in a transition, and the row links must carry the new period from the same tap.
 */
export function useLossPeriod() {
  const router = useRouter();
  const params = useSearchParams();
  const search = params.toString();
  const [seen, setSeen] = useState(search);
  const [period, setPeriod] = useState(() => readPeriod(params));
  // Back / forward to another ?period= on the mounted list: take the URL's period (React's derive-from-props pattern).
  if (search !== seen) {
    setSeen(search);
    setPeriod(readPeriod(params));
  }
  const go = (next: LossPeriod) => {
    setPeriod(next);
    router.replace(lossListHref(periodSearch(next)));
  };

  return {
    period,
    search: periodSearch(period),
    choose: (kind: Exclude<PeriodKind, "custom">) => go({ ...period, kind, from: null, to: null }),
    chooseCustom: (range: { from: string; to: string }) => go({ ...period, kind: "custom", ...range }),
    toggleFlagged: () => go({ ...period, flagged: !period.flagged }),
  };
}
