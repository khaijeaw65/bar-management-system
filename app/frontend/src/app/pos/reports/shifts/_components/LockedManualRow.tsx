import type { HandConfirmedItem } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { reasonText } from "@/app/pos/shift/_lib/shift-format";
import { formatInstantClock } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";

function confirmedLine(row: HandConfirmedItem): string {
  const who = row.confirmedByName === null ? "ยืนยันเมื่อ" : `ยืนยันโดย ${row.confirmedByName}`;
  const reason = row.reason === null ? "" : ` · เหตุผล: ${reasonText(row.reason)}`;
  return `${who} ${formatInstantClock(row.confirmedAt)}${reason}`;
}

// ·1 one hand-confirmed transfer, read-only: the tick state is frozen at close (S① I-2).
export function LockedManualRow({ row }: Readonly<{ row: HandConfirmedItem }>) {
  const line = confirmedLine(row);
  return (
    <li className="flex items-center gap-3 border-b border-line-hairline px-3.5 py-2.5 last:border-b-0">
      <b className="w-10 shrink-0">{row.tableLabel}</b>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="tabular-nums">{formatTHB(row.amount)}</span>
        <span title={line} className="truncate text-small text-text-faint">
          {line}
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <Chip size="sm" variant="soft" color={row.checked ? "success" : "warning"}>
          {row.checked ? "ตรวจแล้ว" : "ยังไม่ตรวจ"}
        </Chip>
        {row.checked ? <span className="text-small text-text-faint">{`${row.checked.byName} ${formatInstantClock(row.checked.at)}`}</span> : null}
      </div>
    </li>
  );
}
