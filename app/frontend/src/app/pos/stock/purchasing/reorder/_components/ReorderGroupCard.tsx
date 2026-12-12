"use client";

import { useIsPhone } from "../../../_hooks/useIsPhone";
import type { ReorderGroup } from "../../_lib/reorder";
import type { ReorderState } from "../_hooks/useReorder";
import { ReorderDesktopTable } from "./ReorderDesktopTable";
import { ReorderPhoneRow } from "./ReorderPhoneRow";

interface ReorderGroupCardProps {
  group: ReorderGroup;
  total: string;
  state: ReorderState;
}

// Board Screen.dc.html:105-135: one supplier card (or ยังไม่มีผู้ขายประจำ) with table ≥ 768px and cards at 390px.
export function ReorderGroupCard({ group, total, state }: Readonly<ReorderGroupCardProps>) {
  const phone = useIsPhone();

  return (
    <section aria-label={group.name} className="flex flex-col gap-2 rounded-card border border-line bg-surface-card p-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-body-strong">{group.name}</span>
        <span className="text-small text-text-muted">{group.terms}</span>
        <div className="flex-1" />
        <span className="text-body-strong tabular-nums">{total}</span>
      </div>
      {phone ? (
        <div className="flex flex-col divide-y divide-line-hairline">
          {group.rows.map((item) => (
            <ReorderPhoneRow key={item.inventoryItemId} item={item} isUnassigned={group.isUnassigned} state={state} />
          ))}
        </div>
      ) : (
        <ReorderDesktopTable group={group} state={state} />
      )}
    </section>
  );
}
