"use client";

import type { Reservation, TableSummary } from "@bar/contracts";
import { Button, Modal } from "@heroui/react";
import { Save } from "lucide-react";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { cn } from "@/lib/utils/cn";
import { useBookingEditor } from "@/hooks/useBookingEditor";
import { BookingAlert } from "./BookingAlert";
import { BookingFields } from "./BookingFields";

interface BookingDialogProps {
  /** The booking being edited, or null for a phone / chat booking. */
  editing: Reservation | null;
  now: number;
  tables: TableSummary[];
  rows: Reservation[];
  onClose: () => void;
  /** BRIEF-129 P-6: called after a successful save only (dismissing calls onClose alone). */
  onDone?: () => void;
}

// bk new / edit (P-4): a dialog, full screen on a phone. Mounted once per open.
export function BookingDialog({ editing, now, tables, rows, onClose, onDone }: Readonly<BookingDialogProps>) {
  const editor = useBookingEditor(editing, now, onClose, onDone);
  const phone = useMedia(PHONE_QUERY);
  const title = editing ? `แก้ไขการจอง · ${editing.guestName} ${editing.headcount} คน` : "จองโต๊ะ (โทร / แชท)";

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal.Container size={phone ? "full" : "lg"} scroll="inside">
        <Modal.Dialog className={cn("flex flex-col gap-3", phone ? "rounded-none" : "max-w-160")}>
          <Modal.Heading className="text-heading">{title}</Modal.Heading>
          <Modal.Body className="flex min-h-0 flex-col gap-3 p-1">
            <BookingAlert errors={editor.errors} failure={editor.failure} />
            <BookingFields editor={editor} editing={editing} tables={tables} rows={rows} />
          </Modal.Body>
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-11 flex-1" onPress={onClose}>ยกเลิก</Button>
            <Button className="min-h-11 flex-1" isDisabled={editor.busy} onPress={editor.submit}>
              <Save aria-hidden size={16} />
              {editing ? "บันทึก" : "บันทึกการจอง"}
            </Button>
          </div>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
