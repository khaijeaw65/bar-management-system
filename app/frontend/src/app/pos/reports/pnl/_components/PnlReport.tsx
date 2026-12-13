import type { Pnl } from "@bar/contracts";
import { BucketsCard } from "./BucketsCard";
import { LossCard } from "./LossCard";
import { PnlCards } from "./PnlCards";
import { PnlHero } from "./PnlHero";
import { Statement } from "./Statement";
import { YearChart } from "./YearChart";

// ui.md Behaviour 1: hero, cards, (year chart,) statement in R3 order; desktop right column = buckets + loss.
export function PnlReport({ pnl, time }: Readonly<{ pnl: Pnl; time: string }>) {
  return (
    <>
      <PnlHero pnl={pnl} time={time} />
      <PnlCards pnl={pnl} />
      {pnl.period === "year" && pnl.months ? <YearChart pnl={pnl} months={pnl.months} /> : null}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <Statement key={`${pnl.period}:${pnl.from}`} pnl={pnl} time={time} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <BucketsCard figures={pnl.current} />
          <LossCard loss={pnl.current.loss} />
        </div>
      </div>
    </>
  );
}
