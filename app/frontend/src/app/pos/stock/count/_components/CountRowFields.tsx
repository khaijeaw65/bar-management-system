import type { RowCheck } from "@/lib/stock/count";
import type { CountEntry } from "@/lib/stock/count";
import type { SheetRow } from "../_lib/count-sheet";
import { CountField } from "./CountField";

export interface CountRowProps {
  row: SheetRow;
  entry: CountEntry;
  check: RowCheck | undefined;
  onChange: (field: "containers" | "rest", value: string) => void;
}

/** นับได้ (containers, or base units without a container) and เศษที่เปิดอยู่ for one row. */
export function ContainersField({ row, entry, check, onChange }: Readonly<CountRowProps>) {
  return (
    <CountField
      label={`${row.item.name} นับได้`}
      suffix={row.containerUnit}
      value={entry.containers}
      error={check ? check.containersError : null}
      onChange={(value) => onChange("containers", value)}
    />
  );
}

export function RestField({ row, entry, check, onChange }: Readonly<CountRowProps>) {
  if (row.restUnit === null) return <span className="text-text-muted">—</span>;
  return (
    <CountField
      label={`${row.item.name} เศษ`}
      suffix={row.restUnit}
      value={entry.rest}
      error={check ? check.restError : null}
      onChange={(value) => onChange("rest", value)}
    />
  );
}
