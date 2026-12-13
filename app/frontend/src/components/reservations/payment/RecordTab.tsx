import type { PaymentMethod } from "@bar/contracts";
import type { PaymentSheetState } from "@/hooks/usePaymentSheet";
import { NoteField } from "./NoteField";
import { PaymentRadios } from "./PaymentRadios";

const METHODS: ReadonlyArray<{ value: PaymentMethod; label: string }> = [
  { value: "promptpay", label: "โอน (ยืนยันเอง)" },
  { value: "cash", label: "เงินสด" },
];

// bk record (P-6): how the money came in and an optional note — required after a refused slip.
export function RecordTab({ sheet }: Readonly<{ sheet: PaymentSheetState }>) {
  return (
    <div className="flex flex-col gap-3">
      <PaymentRadios legend="วิธีรับ" name="record-method" value={sheet.record.method} options={METHODS} inline onChange={(method) => sheet.editRecord({ method })} />
      <NoteField value={sheet.record.note} error={sheet.record.error} onChange={(note) => sheet.editRecord({ note })} />
    </div>
  );
}
