"use client";

import { StockTabs } from "../../_components/StockTabs";
import { useIsPhone } from "../../_hooks/useIsPhone";
import { useLossList } from "../_hooks/useLossList";
import { periodRange } from "../_lib/loss-period";
import { LossBody } from "./LossBody";
import { LossSubTabs } from "./LossSubTabs";
import { PeriodChips } from "./PeriodChips";

// CD-17 loss · 1280: tabs, sub-tab, period chips, then tiles and the rows (or a state).
export function LossScreen() {
  const list = useLossList();
  const phone = useIsPhone();
  const today = list.today;

  return (
    <div className="flex flex-col gap-4">
      <StockTabs current="loss" />
      <LossSubTabs />
      <h1 className="sr-only">ของหาย</h1>
      {today ? (
        <PeriodChips
          period={list.period}
          range={periodRange(list.period, today)}
          today={today}
          flaggedCount={list.all.data ? list.all.data.items.filter((row) => row.flagged).length : null}
          onChoose={list.choose}
          onCustom={list.chooseCustom}
          onToggleFlagged={list.toggleFlagged}
        />
      ) : null}
      <LossBody list={list} phone={phone} />
    </div>
  );
}
