"use client";

import { ShiftAlreadyOpenDataSchema, type ShiftAlreadyOpenData } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { CURRENT_SHIFT_KEY, openShift } from "@/lib/api/shifts";

type Conflict = ShiftAlreadyOpenData["details"];

function conflictOf(error: unknown): Conflict | null {
  if (!(error instanceof ApiError) || error.code !== "SHIFT_ALREADY_OPEN") return null;
  const parsed = ShiftAlreadyOpenDataSchema.safeParse(error.data);
  return parsed.success ? parsed.data.details : null;
}

/** AC 4–5: one POST /shifts per tap (P-7); SHIFT_ALREADY_OPEN → the conflict state, other failures → a Toast. */
export function useOpenShift(onOpened: () => void) {
  const client = useQueryClient();
  const inFlight = useRef(false);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const mutation = useMutation({ mutationFn: openShift });

  const open = (note: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const trimmed = note.trim();
    mutation.mutate(trimmed === "" ? {} : { note: trimmed }, {
      onSuccess: async () => {
        await client.invalidateQueries({ queryKey: CURRENT_SHIFT_KEY });
        onOpened();
      },
      onError: (error) => {
        const found = conflictOf(error);
        if (found) {
          setConflict(found);
          onOpened();
          return;
        }
        toast.danger("เปิดกะไม่สำเร็จ ลองอีกครั้ง");
      },
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  const goToOpenShift = async () => {
    setConflict(null);
    await client.invalidateQueries({ queryKey: CURRENT_SHIFT_KEY });
  };

  return { open, isPending: mutation.isPending, conflict, goToOpenShift };
}
