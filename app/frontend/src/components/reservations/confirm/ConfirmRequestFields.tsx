import type { Reservation, TableSummary } from "@bar/contracts";
import { Globe } from "lucide-react";
import { I18nProvider } from "react-aria-components";
import type { ConfirmRequestState } from "@/hooks/useConfirmRequest";
import { busyValues, depositHint, noticeOf } from "@/lib/reservations/confirm";
import { busySeatIds } from "@/lib/reservations/form";
import { TableChips } from "../dialog/TableChips";
import { TextInput } from "../dialog/TextInput";
import { TimeInput } from "../dialog/TimeInput";
import { RequestAlert } from "./RequestAlert";

interface ConfirmRequestFieldsProps {
  row: Reservation;
  form: ConfirmRequestState;
  info: string;
  perHead: string | null;
  tables: TableSummary[];
  /** The rows on the list, for the busy-table hint. */
  rows: Reservation[];
}

// bk confirm (P-3): who and when, the tables with the busy marks, the deposit and the release time.
export function ConfirmRequestFields({ row, form, info, perHead, tables, rows }: Readonly<ConfirmRequestFieldsProps>) {
  const { values, errors, update } = form;
  return (
    <>
      <p className="flex items-center gap-2 text-small text-text-muted">
        <Globe aria-hidden size={16} />
        {info}
      </p>
      <RequestAlert errorCount={Object.keys(errors).length} notice={noticeOf(form.requests.refusal)} />
      <TableChips
        label="เลือกโต๊ะ / ที่นั่ง"
        tables={tables}
        busy={busySeatIds(tables, rows, busyValues(row, values), row.id)}
        selected={values.tableSeatIds}
        error={errors.tableSeatIds}
        onChange={(tableSeatIds) => update({ tableSeatIds })}
      />
      <p className="text-small text-text-muted">(มีลูกค้า) = มีลูกค้าหรือจองช่วงนั้นแล้ว — เลือกได้ แต่จะเตือน</p>
      <I18nProvider locale="en-GB">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextInput label="มัดจำ (บาท)" inputMode="decimal" value={values.deposit} error={errors.deposit} onChange={(deposit) => update({ deposit })} />
          <TimeInput label="ปล่อยโต๊ะ" value={values.release} error={errors.release} onChange={(release) => update({ release })} />
        </div>
      </I18nProvider>
      <p className="text-small text-text-muted">{depositHint(perHead, row.headcount)}</p>
    </>
  );
}
