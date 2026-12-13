import type { Reservation } from "@bar/contracts";
import { Alert } from "@heroui/react";
import { CircleCheck, PartyPopper } from "lucide-react";
import type { WholeBarConfirmState } from "@/hooks/useWholeBarConfirm";
import { clearedText, wholeBarInfo } from "@/lib/reservations/confirm";
import { TextInput } from "../dialog/TextInput";
import { NightBookings } from "./NightBookings";
import { RequestAlert } from "./RequestAlert";

interface WholeBarFieldsProps {
  row: Reservation;
  form: WholeBarConfirmState;
  onCancel: (row: Reservation) => void;
  onMove: (row: Reservation) => void;
}

// bk whole-bar confirm (P-6, board WB): who, the night's table bookings to clear, fee and deposit, what confirming does.
export function WholeBarFields({ row, form, onCancel, onMove }: Readonly<WholeBarFieldsProps>) {
  const { values, errors, items, update } = form;
  const cleared = clearedText(form.done, items.length);
  return (
    <>
      <p className="flex items-center gap-2 text-small text-text-muted">
        <PartyPopper aria-hidden size={16} />
        {wholeBarInfo(row)}
      </p>
      <RequestAlert errorCount={Object.keys(errors).length} notice={form.notice} />
      {items.length > 0 ? <OverlapAlert count={items.length} /> : null}
      {items.length > 0 ? <NightBookings items={items} onCancel={onCancel} onMove={onMove} /> : null}
      {cleared ? (
        <p className="flex items-center gap-2 text-small text-success-fg">
          <CircleCheck aria-hidden size={16} />
          {cleared}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput label="ค่าเหมาร้าน (รายได้อื่น ไม่หักจากบิล)" inputMode="decimal" value={values.fee} error={errors.fee} onChange={(fee) => update({ fee })} />
        <TextInput label="มัดจำ (หักจากบิลงาน)" inputMode="decimal" value={values.deposit} error={errors.deposit} onChange={(deposit) => update({ deposit })} />
      </div>
      <p className="text-small text-text-muted">ยืนยันแล้ว: ปิดรับจองโต๊ะ + ขายตั๋วที่ทับช่วงนี้ · หน้าเว็บขึ้น ปิดรับลูกค้าทั่วไป · ปฏิทินขึ้น Private</p>
    </>
  );
}

function OverlapAlert({ count }: Readonly<{ count: number }>) {
  return (
    <Alert status="warning" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{`มีการจองโต๊ะ ${count} รายการในคืนนั้น`}</Alert.Title>
        <Alert.Description>ยกเลิกหรือย้ายวันทุกรายการก่อน แล้วจึงยืนยันเหมาร้าน · ลูกค้าที่จ่ายมัดจำแล้วจะไปขั้นคืน / ริบมัดจำ</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}
