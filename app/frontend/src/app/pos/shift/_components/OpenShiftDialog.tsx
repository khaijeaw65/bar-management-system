"use client";

import { Button, Input, Label, TextField } from "@heroui/react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock, Play } from "lucide-react";
import { useState } from "react";
import { useMe } from "@/hooks/useMe";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getVenue } from "@/lib/api/venue";
import { businessToday, formatInstantClock } from "@/lib/utils/business-date";
import { buddhistDate } from "../_lib/shift-format";
import { InfoLine } from "./InfoLine";
import { ShiftDialogFrame } from "./ShiftDialogFrame";

const NOTE_MAX = 500;

interface OpenShiftDialogProps {
  now: number;
  isPending: boolean;
  onOpen: (note: string) => void;
  onClose: () => void;
}

// open ·2 / ·3 (sheet at 390, ·7): the business day from the venue cut-off, the time now and who opens (AC 4).
export function OpenShiftDialog({ now, isPending, onOpen, onClose }: Readonly<OpenShiftDialogProps>) {
  const [note, setNote] = useState("");
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false });
  const me = useMe();
  const cutoff = venue.data?.businessDayCutoff;
  const actions = (
    <>
      <Button variant="secondary" className="min-h-11" onPress={onClose}>
        ยกเลิก
      </Button>
      <Button className="min-h-11" isPending={isPending} isDisabled={isPending} onPress={() => onOpen(note)}>
        <Play aria-hidden size={16} />
        เปิดกะ
      </Button>
    </>
  );

  return (
    <ShiftDialogFrame label="เปิดกะ" heading="เปิดกะ?" actions={actions} onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        {cutoff ? <InfoLine icon={CalendarDays} text={`วันทำการ ${buddhistDate(businessToday(new Date(now), cutoff))} (ตัดรอบ ${cutoff})`} /> : null}
        {me.data ? <InfoLine icon={Clock} text={`เวลาเปิด ${formatInstantClock(new Date(now).toISOString())} · เปิดโดย ${me.data.displayName}`} /> : null}
      </div>
      <TextField variant="secondary" value={note} onChange={setNote} maxLength={NOTE_MAX}>
        <Label>หมายเหตุ (ไม่บังคับ)</Label>
        <Input placeholder="เช่น กะวันศุกร์ งานเลี้ยงรอบ 21:00" />
      </TextField>
    </ShiftDialogFrame>
  );
}
