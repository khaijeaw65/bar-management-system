"use client";

import type { Event } from "@bar/contracts";
import { useState } from "react";
import { presignEventImage } from "@/lib/api/events";
import { generateUuid } from "@/lib/utils/uuid";
import { usePhotoUpload } from "../../../menu/_hooks/usePhotoUpload";
import { checkDraft, draftOf, emptyDraft, type DraftErrors, type EventDraft } from "../_lib/form";
import { capacityRefusal } from "../_lib/sale";
import { useSaveEvent } from "./useSaveEvent";

// One editor = one dialog open: its own draft, and one Idempotency-Key reused on resubmit (P-5).
export function useEventEditor(event: Event | null, onClose: () => void) {
  const [draft, setDraft] = useState<EventDraft>(() => (event ? draftOf(event) : emptyDraft()));
  const [saved, setSaved] = useState(event);
  const [attempt, setAttempt] = useState(() => ({ tried: false, failure: null as { error: unknown } | null, key: generateUuid() }));
  // P-4: the API's seats refusal shows under จำนวนที่นั่ง, not in the Alert; `errors` holds only the client checks.
  const [capacityError, setCapacityError] = useState<string | undefined>(undefined);
  const update = (patch: Partial<EventDraft>) => {
    if ("capacity" in patch) setCapacityError(undefined);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const refused = (error: unknown) => {
    const seats = capacityRefusal(error);
    if (seats !== null) return setCapacityError(seats);
    setAttempt((current) => ({ ...current, failure: { error } }));
  };

  const upload = usePhotoUpload(presignEventImage, ({ key, preview }) => update({ poster: { key, url: preview } }));
  const mutation = useSaveEvent({
    onClose,
    onRefused: refused,
    onPublishRefused: (written, error) => {
      setSaved(written);
      setDraft(draftOf(written));
      refused(error);
    },
  });

  const check = checkDraft(draft);
  const errors: DraftErrors = attempt.tried && check.errors ? check.errors : {};

  const submit = (publish: boolean) => {
    setAttempt((current) => ({ ...current, tried: true, failure: null }));
    setCapacityError(undefined);
    if (check.body) mutation.mutate({ id: saved ? saved.id : null, body: check.body, publish, idempotencyKey: attempt.key });
  };

  return {
    draft,
    update,
    saved,
    errors,
    capacityError,
    failure: attempt.failure,
    upload,
    busy: mutation.isPending || upload.state.status === "uploading",
    submit,
  };
}

export type EventEditorState = ReturnType<typeof useEventEditor>;
