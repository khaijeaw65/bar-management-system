"use client";

import { TicketCodeSchema, type PublicEvent } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { checkInTicket } from "@/lib/api/ticket-door";
import { refusalResult, validResult, type DoorResult } from "../_lib/result";

// P-5: one check-in at a time; every answer ends on an empty, focused code field.
export function useCheckIn(event: PublicEvent | undefined) {
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [result, setResult] = useState<DoorResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const client = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ eventId, code: sent }: { eventId: string; eventTitle: string; code: string }) =>
      checkInTicket({ eventId, code: sent }),
    onSuccess: (data, { eventId, eventTitle }) => {
      setResult(validResult(data, eventTitle));
      toast.success(`เช็กอิน ${data.shortCode} แล้ว`, { description: `${data.buyerName} · ใบที่ ${data.position} / ${data.holdQty}` });
      void client.invalidateQueries({ queryKey: ["tickets", "door-summary", eventId] });
    },
    onError: (error, sent) => setResult(refusalResult(error, sent.code)),
    onSettled: (_data, _error, { eventId }) => {
      setCode("");
      inputRef.current?.focus();
      // Whatever the answer, the rows' "who is in" may have moved.
      void client.invalidateQueries({ queryKey: ["tickets", "search", eventId] });
    },
  });

  return {
    code,
    codeError,
    result,
    inputRef,
    pending: mutation.isPending,
    type: (value: string) => {
      setCode(value.toUpperCase().replace(/\s/g, ""));
      setCodeError(null);
    },
    submit: (value: string) => {
      if (!event || mutation.isPending) return;
      const parsed = TicketCodeSchema.safeParse(value);
      if (!parsed.success) {
        setCodeError(parsed.error.issues.map((issue) => issue.message).join(" "));
        return;
      }
      setCode(parsed.data);
      setCodeError(null);
      setResult(null);
      mutation.mutate({ eventId: event.id, eventTitle: event.title, code: parsed.data });
    },
  };
}
