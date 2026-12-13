import type { TableSummary } from "@bar/contracts";
import { Button } from "@heroui/react";
import { TriangleAlert } from "lucide-react";
import { useId } from "react";

interface TableChipsProps {
  /** BRIEF-129 P-3: the confirm dialog says "เลือกโต๊ะ / ที่นั่ง"; W4 keeps "โต๊ะ". */
  label?: string;
  tables: TableSummary[];
  busy: ReadonlySet<string>;
  selected: string[];
  error?: string;
  onChange: (ids: string[]) => void;
}

// P-4: busy seats say "(มีลูกค้า)"; picking one warns and never blocks.
export function TableChips({ label = "โต๊ะ", tables, busy, selected, error, onChange }: Readonly<TableChipsProps>) {
  const labelId = useId();
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id]);
  const pickedBusy = selected.some((id) => busy.has(id));
  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-small font-medium">{label}</span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
        {tables.map((seat) => (
          <Button key={seat.id} size="sm" variant={selected.includes(seat.id) ? "primary" : "secondary"} aria-pressed={selected.includes(seat.id)} onPress={() => toggle(seat.id)}>
            {busy.has(seat.id) ? `${seat.label} (มีลูกค้า)` : seat.label}
          </Button>
        ))}
      </div>
      {pickedBusy ? (
        <p className="flex items-center gap-1.5 text-small text-warning-fg">
          <TriangleAlert aria-hidden size={14} />
          โต๊ะนี้มีลูกค้าหรือจองช่วงนั้นแล้ว — บันทึกได้ แต่ตรวจกับลูกค้าก่อน
        </p>
      ) : null}
      {error ? <p className="text-small text-text-danger">{error}</p> : null}
    </div>
  );
}
