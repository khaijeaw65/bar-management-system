import type { TableSummary } from "@bar/contracts";
import { Button } from "@heroui/react";
import { TriangleAlert } from "lucide-react";

interface TableChipsProps {
  tables: TableSummary[];
  busy: ReadonlySet<string>;
  selected: string[];
  error?: string;
  onChange: (ids: string[]) => void;
}

// P-4: busy seats say "(มีลูกค้า)"; picking one warns and never blocks.
export function TableChips({ tables, busy, selected, error, onChange }: Readonly<TableChipsProps>) {
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id]);
  const pickedBusy = selected.some((id) => busy.has(id));
  return (
    <div className="flex flex-col gap-1.5">
      <span id="booking-tables-label" className="text-small font-medium">โต๊ะ</span>
      <div role="group" aria-labelledby="booking-tables-label" className="flex flex-wrap gap-1.5">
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
