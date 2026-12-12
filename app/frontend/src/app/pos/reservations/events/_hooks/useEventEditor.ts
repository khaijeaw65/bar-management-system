"use client";

import type { Event } from "@bar/contracts";
import { useState } from "react";
import { presignEventImage } from "@/lib/api/events";
import { generateUuid } from "@/lib/utils/uuid";
import { usePhotoUpload } from "../../../menu/_hooks/usePhotoUpload";
import { checkDraft, draftOf, emptyDraft, type DraftErrors, type EventDraft } from "../_lib/form";
import { useSaveEvent } from "./useSaveEvent";

// One editor = one dialog open: its own draft, and one Idempotency-Key reused on resubmit (P-5).
export function useEventEditor(event: Event | null, onClose: () => void) {
  const [draft, setDraft] = useState<EventDraft>(() => (event ? draftOf(event) : emptyDraft()));
  const [saved, setSaved] = useState(event);
  const [attempt, setAttempt] = useState(() => ({ tried: false, failure: null as { error: unknown } | null, key: generateUuid() }));
  const update = (patch: Partial<EventDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const refused = (error: unknown) => setAttempt((current) => ({ ...current, failure: { error } }));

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
    if (check.body) mutation.mutate({ id: saved ? saved.id : null, body: check.body, publish, idempotencyKey: attempt.key });
  };

  return {
    draft,
    update,
    saved,
    errors,
    failure: attempt.failure,
    upload,
    busy: mutation.isPending || upload.state.status === "uploading",
    submit,
  };
}

export type EventEditorState = ReturnType<typeof useEventEditor>;
