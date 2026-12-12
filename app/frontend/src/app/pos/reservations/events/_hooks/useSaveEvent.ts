"use client";

import type { Event, EventWrite } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";
import { createEvent, publishEvent, updateEvent } from "@/lib/api/events";
import { EVENTS_KEY } from "./useEvents";

export interface SaveRequest {
  /** The event being edited, or null for a new one. */
  id: string | null;
  body: EventWrite;
  publish: boolean;
  idempotencyKey: string;
}

interface SaveHandlers {
  onClose: () => void;
  /** P-6: the write went through and publish did not. */
  onPublishRefused: (written: Event, error: unknown) => void;
  onRefused: (error: unknown) => void;
}

async function send({ id, body, publish, idempotencyKey }: SaveRequest) {
  const written = id === null ? await createEvent(body, idempotencyKey) : await updateEvent(id, body);
  if (!publish) return { written, refusal: null };
  try {
    await publishEvent(written.id);
    return { written, refusal: null };
  } catch (error) {
    return { written, refusal: { error } };
  }
}

function announce(title: string, request: SaveRequest) {
  if (request.publish) toast.success(`เผยแพร่ ${title} แล้ว`, { description: "ขึ้นหน้าเว็บร้าน" });
  else toast.success(request.id === null ? "บันทึกร่างแล้ว" : "บันทึกแล้ว");
}

export function useSaveEvent({ onClose, onPublishRefused, onRefused }: SaveHandlers) {
  const client = useQueryClient();
  const refresh = () => void client.invalidateQueries({ queryKey: EVENTS_KEY });

  return useMutation({
    mutationFn: send,
    onSuccess: ({ written, refusal }, request) => {
      refresh();
      if (refusal) return onPublishRefused(written, refusal.error);
      announce(written.title, request);
      onClose();
    },
    onError: (error) => {
      if (isPermissionDenied(error)) return;
      // AC 10: the row on screen is stale, so close and read the list again.
      if (error instanceof ApiError && error.code === "INVALID_STATE_TRANSITION") {
        toast.danger(error.message);
        refresh();
        return onClose();
      }
      onRefused(error);
    },
  });
}
