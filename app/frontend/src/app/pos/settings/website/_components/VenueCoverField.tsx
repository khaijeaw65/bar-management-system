"use client";

import { Button, ProgressBar } from "@heroui/react";
import { ImageIcon } from "lucide-react";
import { useRef } from "react";
import { usePhotoUpload } from "@/app/pos/menu/_hooks/usePhotoUpload";
import { presignVenueImage } from "@/lib/api/venue-profile";

// P-6: wide cover on the shared upload hook; a failed upload leaves the saved cover and the form still saves.
export function VenueCoverField({
  preview,
  onUploaded,
  onRemove,
}: Readonly<{ preview: string | null; onUploaded: (photo: { key: string; preview: string }) => void; onRemove: () => void }>) {
  const input = useRef<HTMLInputElement>(null);
  const upload = usePhotoUpload(presignVenueImage, onUploaded);
  const uploading = upload.state.status === "uploading";

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label text-text-muted">รูปปก</span>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="เลือกไฟล์รูปปก"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload.pick(file);
          event.target.value = "";
        }}
      />
      <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-card bg-surface-input text-text-faint">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL or local blob, not optimisable
          <img src={preview} alt="รูปปก" className="size-full object-cover" />
        ) : (
          <ImageIcon aria-hidden className="size-8" />
        )}
      </div>
      {uploading ? (
        <ProgressBar.Root aria-label="กำลังอัปโหลดรูปปก" value={upload.state.status === "uploading" ? upload.state.progress : 0} minValue={0} maxValue={100}>
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar.Root>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" isDisabled={uploading} onPress={() => input.current?.click()}>
          เปลี่ยนรูปปก
        </Button>
        {preview ? (
          <Button size="sm" variant="ghost" isDisabled={uploading} onPress={onRemove}>
            ลบรูปปก
          </Button>
        ) : null}
      </div>
      {upload.state.status === "error" ? (
        <p role="alert" className="text-small text-text-danger">
          อัปโหลดรูปไม่สำเร็จ
        </p>
      ) : null}
    </div>
  );
}
