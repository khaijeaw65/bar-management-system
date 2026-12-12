"use client";

import type { VenueProfile } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { saveVenueProfile } from "@/lib/api/venue-profile";
import { draftOf, validate, type DraftErrors, type VenueDraft } from "./venue-draft";
import { VENUE_PROFILE_KEY } from "./useVenueProfile";

// P-5: the form is its own state — gallery calls refresh the query but never reset these fields.
export function useVenueProfileForm(profile: VenueProfile) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<VenueDraft>(() => draftOf(profile));
  const [invalid, setInvalid] = useState<{ errors: DraftErrors; count: number } | null>(null);
  const mutation = useMutation({
    mutationFn: saveVenueProfile,
    onSuccess: (next) => {
      client.setQueryData(VENUE_PROFILE_KEY, next);
      setDraft(draftOf(next));
      toast.success("บันทึกแล้ว");
    },
  });
  const failure = mutation.error instanceof ApiError ? mutation.error.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง";

  return {
    draft,
    errors: invalid?.errors ?? {},
    invalidCount: invalid?.count ?? 0,
    failure: mutation.isError ? failure : null,
    pending: mutation.isPending,
    set: <K extends keyof VenueDraft>(key: K, value: VenueDraft[K]) => {
      setDraft((current) => ({ ...current, [key]: value }));
      mutation.reset();
    },
    setCover: (key: string | null, preview: string | null) => {
      setDraft((current) => ({ ...current, coverPhotoKey: key, coverPreview: preview }));
      mutation.reset();
    },
    save: () => {
      if (mutation.isPending) return;
      const result = validate(draft);
      setInvalid(result.ok ? null : { errors: result.errors, count: result.count });
      if (result.ok) mutation.mutate(result.body);
    },
  };
}
