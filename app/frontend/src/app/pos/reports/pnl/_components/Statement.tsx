"use client";

import type { Pnl, PnlPeriod } from "@bar/contracts";
import { useState } from "react";
import { columnLabels } from "../_lib/pnl-view";
import { statementEntries, type GroupKey } from "../_lib/statement";
import { CompareSwitch } from "./CompareSwitch";
import { StatementLine } from "./StatementLine";

const HEAD = "py-2 pr-3 font-semibold";

// AC 1, 8 (CD-22 pnl·12–14): groups start closed; last period's column is behind a switch.
export function Statement({ pnl, time }: Readonly<{ pnl: Pnl; time: string }>) {
  const [open, setOpen] = useState<ReadonlySet<GroupKey>>(new Set());
  const [compare, setCompare] = useState(false);
  const labels = columnLabels(pnl, time);
  const toggle = (group: GroupKey) =>
    setOpen((keys) => new Set(keys.has(group) ? [...keys].filter((key) => key !== group) : [...keys, group]));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <StatementHead period={pnl.period} now={labels.now} compare={compare} onCompare={setCompare} />
      <div className="overflow-hidden rounded-card border border-line bg-surface-card">
        <table aria-label="งบกำไรขาดทุน" className="w-full text-body-md">
          <thead className="bg-bg-sunken text-small text-text-faint">
            <tr>
              <th scope="col" className={`${HEAD} pl-3 text-left`}>รายการ</th>
              <th scope="col" className={`${HEAD} text-right`}>{labels.now}</th>
              {compare ? <th scope="col" className={`${HEAD} hidden text-right md:table-cell`}>{labels.before}</th> : null}
              <th scope="col" className={`${HEAD} hidden text-right md:table-cell`}>เทียบ</th>
            </tr>
          </thead>
          <tbody>
            {statementEntries(pnl, open).map((entry) =>
              entry.kind === "note" ? (
                <tr key={entry.key} className="border-t border-line-hairline">
                  <td colSpan={compare ? 4 : 3} className="px-3 py-2 text-small text-text-faint">{entry.text}</td>
                </tr>
              ) : (
                <StatementLine key={entry.key} row={entry} compare={compare} open={entry.group !== undefined && open.has(entry.group)} onToggle={toggle} />
              ),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface StatementHeadProps {
  period: PnlPeriod;
  now: string;
  compare: boolean;
  onCompare: (compare: boolean) => void;
}

function StatementHead({ period, now, compare, onCompare }: Readonly<StatementHeadProps>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-small text-text-muted">{`งบกำไรขาดทุน · ${now}`}</h2>
      <CompareSwitch period={period} selected={compare} onChange={onCompare} />
    </div>
  );
}
