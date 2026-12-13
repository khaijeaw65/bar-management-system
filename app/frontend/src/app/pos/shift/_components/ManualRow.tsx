import type { HandConfirmedItem } from "@bar/contracts";
import { Checkbox, Chip, Label } from "@heroui/react";
import { formatInstantClock } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { reasonText } from "../_lib/shift-format";

interface ManualRowProps {
  row: HandConfirmedItem;
  isDisabled: boolean;
  onToggle: (on: boolean) => void;
}

function confirmedLine(row: HandConfirmedItem): string {
  const who = row.confirmedByName === null ? "ยืนยันเมื่อ" : `ยืนยันโดย ${row.confirmedByName}`;
  const reason = row.reason === null ? "" : ` · เหตุผล: ${reasonText(row.reason)}`;
  const note = row.note === null ? "" : ` · ${row.note}`;
  return `${who} ${formatInstantClock(row.confirmedAt)}${reason}${note}`;
}

// ② one hand-confirmed transfer: the tick toggles POST / DELETE …/check (AC 8); long names truncate with a tooltip.
export function ManualRow({ row, isDisabled, onToggle }: Readonly<ManualRowProps>) {
  const amount = formatTHB(row.amount);
  const label = `ตรวจแล้ว ${row.tableLabel} ${amount}`;
  const line = confirmedLine(row);
  return (
    <li className="flex items-center gap-3 border-b border-line-hairline px-3.5 py-2.5 last:border-b-0">
      <Checkbox aria-label={label} isSelected={row.checked !== null} isDisabled={isDisabled} onChange={onToggle}>
        <Checkbox.Content aria-label={label}>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label className="sr-only">{label}</Label>
        </Checkbox.Content>
      </Checkbox>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <b>{row.tableLabel}</b>
          <span className="tabular-nums">{amount}</span>
        </div>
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
