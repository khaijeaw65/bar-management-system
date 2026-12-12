"use client";

import type { Reservation, TableSummary, VenueSettings } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Check, X } from "lucide-react";
import { useConfirmRequest } from "@/hooks/useConfirmRequest";
import { useVenueSettings } from "@/hooks/useVenueSettings";
import { requestInfo } from "@/lib/reservations/confirm";
import { ConfirmRequestFields } from "./ConfirmRequestFields";
import { RequestShell } from "./RequestShell";

interface ConfirmRequestDialogProps {
  row: Reservation;
  now: number;
  tables: TableSummary[];
  rows: Reservation[];
  onClose: () => void;
}

// bk confirm (P-3): mounted once per open. The venue answered before any row could show (the list needs its cut-off).
export function ConfirmRequestDialog(props: Readonly<ConfirmRequestDialogProps>) {
  const venue = useVenueSettings().data;
  return venue ? <ConfirmRequestForm {...props} venue={venue} /> : null;
}

function ConfirmRequestForm({ row, now, tables, rows, onClose, venue }: Readonly<ConfirmRequestDialogProps & { venue: VenueSettings }>) {
  const form = useConfirmRequest(row, venue.depositPerHead, onClose);
  const off = form.requests.busy || form.requests.taken;
  const footer = (
    <div className="flex w-full gap-2">
      <Button variant="secondary" className="min-h-11 flex-1" onPress={onClose}>ยกเลิก</Button>
      <Button variant="danger" className="min-h-11 flex-1" isDisabled={off} onPress={form.decline}>
        <X aria-hidden size={16} />
        ปฏิเสธ
      </Button>
      <Button className="min-h-11 flex-1" isDisabled={off} onPress={form.submit}>
        <Check aria-hidden size={16} />
        ยืนยัน
      </Button>
    </div>
  );
  return (
    <RequestShell title={`ยืนยันคำขอ · ${row.guestName} ${row.headcount} คน`} onClose={onClose} footer={footer}>
      <ConfirmRequestFields
        row={row}
        form={form}
        info={requestInfo(row, now, venue.businessDayCutoff)}
        perHead={venue.depositPerHead}
        tables={tables}
        rows={rows}
      />
    </RequestShell>
  );
}
