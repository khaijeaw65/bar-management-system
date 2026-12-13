import type { Reservation, TableSummary } from "@bar/contracts";
import { busySeatIds } from "@/lib/reservations/form";
import type { BookingEditorState } from "@/hooks/useBookingEditor";
import { TableChips } from "./TableChips";
import { TextInput } from "./TextInput";
import { WhenInputs } from "./WhenInputs";

interface BookingFieldsProps {
  editor: BookingEditorState;
  editing: Reservation | null;
  tables: TableSummary[];
  /** The rows on the list, for the busy-table hint. */
  rows: Reservation[];
}

// P-4: no deposit field in W4 (W6 adds it); the note keeps a guest's note on edit.
export function BookingFields({ editor, editing, tables, rows }: Readonly<BookingFieldsProps>) {
  const { values, errors, update } = editor;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput label="ชื่อลูกค้า" value={values.guestName} error={errors.guestName} onChange={(guestName) => update({ guestName })} />
        <TextInput label="เบอร์โทร (ไม่บังคับ)" inputMode="tel" value={values.guestPhone} error={errors.guestPhone} onChange={(guestPhone) => update({ guestPhone })} />
      </div>
      <TextInput label="จำนวนคน" inputMode="numeric" value={values.headcount} error={errors.headcount} onChange={(headcount) => update({ headcount })} />
      <WhenInputs values={values} errors={errors} onChange={update} />
      <TableChips
        tables={tables}
        busy={busySeatIds(tables, rows, values, editing ? editing.id : null)}
        selected={values.tableSeatIds}
        error={errors.tableSeatIds}
        onChange={(tableSeatIds) => update({ tableSeatIds })}
      />
      <TextInput label="หมายเหตุ" multiline value={values.note} error={errors.note} onChange={(note) => update({ note })} />
    </div>
  );
}
