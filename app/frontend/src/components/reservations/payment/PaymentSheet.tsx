"use client";

import type { Reservation, ReservationPaymentKind } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Check } from "lucide-react";
import { usePaymentSheet, type PaymentSheetState } from "@/hooks/usePaymentSheet";
import { sheetTitle, type Money } from "@/lib/reservations/payment";
import { RequestShell } from "../confirm/RequestShell";
import { PaymentAlert } from "./PaymentAlert";
import { PaymentTabs } from "./PaymentTabs";
import { QrTab } from "./QrTab";
import { RecordTab } from "./RecordTab";
import { SlipTab } from "./SlipTab";

interface PaymentSheetProps {
  row: Reservation;
  kind: ReservationPaymentKind;
  money: Money;
  onClose: () => void;
}

/** P-3 footer: [ปิด] + the open tab's action. */
function Footer({ sheet, onClose }: Readonly<{ sheet: PaymentSheetState; onClose: () => void }>) {
  const primary = {
    qr: { label: "รอสลิป", disabled: false, press: () => sheet.choose("slip") },
    slip: { label: "ตรวจสลิป", disabled: sheet.slip.image === null || sheet.busy, press: sheet.checkSlip },
    record: { label: "บันทึกว่าจ่ายแล้ว", disabled: sheet.busy, press: sheet.submitRecord },
  }[sheet.tab];
  return (
    <div className="grid w-full grid-cols-2 gap-2">
      <Button variant="secondary" className="min-h-11 w-full" onPress={onClose}>ปิด</Button>
      <Button className="min-h-11 w-full" isDisabled={primary.disabled} onPress={primary.press}>
        {sheet.tab === "qr" ? null : <Check aria-hidden size={16} />}
        {primary.label}
      </Button>
    </div>
  );
}

// bk deposit QR · checking · SLIP_ALREADY_USED · record · paid; PG2 for the fee (P-3 – P-6); pos390 ·6 below 640 px.
export function PaymentSheet({ row, kind, money, onClose }: Readonly<PaymentSheetProps>) {
  const sheet = usePaymentSheet(row, kind, money, onClose);
  return (
    <RequestShell title={sheetTitle(row, kind, money)} onClose={onClose} footer={<Footer sheet={sheet} onClose={onClose} />}>
      <PaymentTabs value={sheet.tab} onChange={sheet.choose} />
      {sheet.alert ? <PaymentAlert title={sheet.alert} /> : null}
      {sheet.tab === "qr" ? <QrTab qr={sheet.qr} kind={kind} money={money} /> : null}
      {sheet.tab === "slip" ? <SlipTab sheet={sheet} /> : null}
      {sheet.tab === "record" ? <RecordTab sheet={sheet} /> : null}
    </RequestShell>
  );
}
