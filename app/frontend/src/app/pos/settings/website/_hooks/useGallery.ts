"use client";

import type { VenuePhoto, VenueProfile } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { usePhotoUpload } from "@/app/pos/menu/_hooks/usePhotoUpload";
import { ApiError } from "@/lib/api/errors";
import { addVenuePhoto, presignVenueImage, removeVenuePhoto, reorderVenuePhotos } from "@/lib/api/venue-profile";
import { VENUE_PROFILE_KEY } from "./useVenueProfile";

export const GALLERY_LIMIT = 8;

/** P-5: every gallery action saves at once through its own call and only touches `photos` in the query. */
export function useGallery(photos: VenuePhoto[]) {
  const client = useQueryClient();
  const setPhotos = (next: (current: VenuePhoto[]) => VenuePhoto[]) =>
    client.setQueryData<VenueProfile>(VENUE_PROFILE_KEY, (old) => (old ? { ...old, photos: next(old.photos) } : old));
  const refetch = () => void client.invalidateQueries({ queryKey: VENUE_PROFILE_KEY });

  const add = useMutation({
    // P-8: one Idempotency-Key per picked file.
    mutationFn: (key: string) => addVenuePhoto(key, crypto.randomUUID()),
    onSuccess: (photo) => setPhotos((current) => [...current, photo]),
    onError: (error) => {
      const isLimit = error instanceof ApiError && error.code === "VENUE_PHOTO_LIMIT";
      toast.danger(isLimit ? "ใส่รูปได้ไม่เกิน 8 รูป" : "เพิ่มรูปไม่สำเร็จ — ลองอีกครั้ง");
      refetch();
    },
  });
  const remove = useMutation({
    mutationFn: removeVenuePhoto,
    onSuccess: ({ id }) => setPhotos((current) => current.filter((photo) => photo.id !== id)),
    onError: () => {
      toast.danger("ลบรูปไม่สำเร็จ — ลองอีกครั้ง");
      refetch();
    },
  });
  // Quick moves overlap: only the newest move's answer may replace the tiles, so an older one cannot snap them back.
  const latestMove = useRef(0);
  const reorder = useMutation({
    mutationFn: (move: { ids: string[]; serial: number }) => reorderVenuePhotos(move.ids),
    onSuccess: (saved, move) => {
      if (move.serial === latestMove.current) setPhotos(() => saved);
    },
    onError: (error) => {
      const isStale = error instanceof ApiError && error.status === 400;
      toast.danger(isStale ? "ลำดับรูปเปลี่ยนจากที่อื่น — โหลดใหม่แล้ว" : "บันทึกลำดับรูปไม่สำเร็จ — โหลดใหม่แล้ว");
      refetch();
    },
  });
  const upload = usePhotoUpload(presignVenueImage, ({ key }) => add.mutate(key));
  const uploadFailed = upload.state.status === "error";
  useEffect(() => {
    if (uploadFailed) toast.danger("อัปโหลดรูปไม่สำเร็จ");
  }, [uploadFailed]);

  return {
    busy: upload.state.status === "uploading" || add.isPending,
    pick: (file: File) => void upload.pick(file),
    remove: (id: string) => remove.mutate(id),
    /** Moves the tile at once, then saves the whole order (DR-055). */
    move: (ids: string[]) => {
      setPhotos((current) => ids.flatMap((id) => current.filter((photo) => photo.id === id)));
      latestMove.current += 1;
      reorder.mutate({ ids, serial: latestMove.current });
    },
    full: photos.length >= GALLERY_LIMIT,
  };
}

