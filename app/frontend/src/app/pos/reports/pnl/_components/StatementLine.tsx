import { ChevronDown, ChevronRight, Info } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { thb } from "../_lib/money";
import { delta } from "../_lib/pnl-view";
import type { GroupKey, StatementRow } from "../_lib/statement";
import { DeltaText } from "./DeltaText";

interface StatementLineProps {
  row: StatementRow;
  compare: boolean;
  open: boolean;
  onToggle: (group: GroupKey) => void;
}

const COST_INFO = "ทุกบรรทัดออเดอร์อยู่ในกลุ่มเดียว: ขาย · คอมพ์ · ของเสีย · คืน";

function LineName({ row, open, onToggle }: Readonly<Omit<StatementLineProps, "compare">>) {
  const Caret = open ? ChevronDown : ChevronRight;
  const group = row.group;
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      {group ? (
        <button type="button" aria-expanded={open} onClick={() => onToggle(group)} className="flex cursor-pointer items-center gap-1 font-semibold">
          <Caret aria-hidden size={16} />
          {row.label}
        </button>
      ) : (
        <span>{row.label}</span>
      )}
      {row.count === undefined ? null : <span className="rounded-full bg-surface-raised px-2 text-small text-text-muted">{row.count}</span>}
      {group === "cost" ? <span title={COST_INFO} className="text-text-faint"><Info aria-hidden size={14} /></span> : null}
      {row.link ? <Link href={row.link.href as Route} className="hidden text-small text-text-accent md:inline">{row.link.text}</Link> : null}
    </span>
  );
}

// On a phone the Δ % sits under the amount and the previous column is hidden (ui.md Behaviour 1).
export function StatementLine({ row, compare, open, onToggle }: Readonly<StatementLineProps>) {
  const change = delta(row.current, row.previous, row.cost);
  return (
    <tr className={cn("border-t border-line-hairline", row.strong && "bg-bg-sunken font-bold")}>
      <th scope="row" className={cn("min-w-0 py-2.5 pr-3 pl-3 text-left font-normal", row.strong && "font-bold", row.indented && "pl-8")}>
        <LineName row={row} open={open} onToggle={onToggle} />
        {row.hint ? <span className="block text-small text-text-faint">{row.hint}</span> : null}
      </th>
      <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
        <span className="block">{thb(row.current)}</span>
        <DeltaText delta={change} className="block text-small md:hidden" />
      </td>
      {compare ? <td className="hidden py-2.5 pr-3 text-right whitespace-nowrap text-text-muted tabular-nums md:table-cell">{thb(row.previous)}</td> : null}
      <td className="hidden py-2.5 pr-3 text-right whitespace-nowrap md:table-cell">
        <DeltaText delta={change} />
      </td>
    </tr>
  );
}
