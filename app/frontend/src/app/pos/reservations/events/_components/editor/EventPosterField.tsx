"use client";

import { Button, ProgressBar } from "@heroui/react";
import { ImagePlus, Upload } from "lucide-react";
import { useRef } from "react";
import type { UploadState } from "../../../../menu/_hooks/usePhotoUpload";

interface EventPosterFieldProps {
  poster: { url: string | null } | null;
  upload: UploadState;
  onPick: (file: File) => void;
  onRemove: () => void;
}

function UploadStatus({ upload }: Readonly<{ upload: UploadState }>) {
  if (upload.status === "idle") return null;
  if (upload.status === "error") {
    return <p role="alert" className="text-small text-text-danger">อัปโหลดรูปไม่สำเร็จ</p>;
  }
  return (
    <ProgressBar.Root aria-label="กำลังอัปโหลด" value={upload.progress} minValue={0} maxValue={100}>
      <ProgressBar.Track>
        <ProgressBar.Fill />
      </ProgressBar.Track>
    </ProgressBar.Root>
  );
}

// P-5: a 4:5 poster; the upload itself is the menu photo hook.
export function EventPosterField({ poster, upload, onPick, onRemove }: Readonly<EventPosterFieldProps>) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex gap-3">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="เลือกไฟล์โปสเตอร์"
        className="sr-only"
        onChange={(change) => {
          const file = change.target.files?.[0];
          if (file) onPick(file);
          change.target.value = "";
        }}
      />
      <div className="flex aspect-4/5 w-24 shrink-0 items-center justify-center overflow-hidden rounded-card bg-surface-raised text-text-faint">
        {poster?.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL or local blob, not optimisable
          <img src={poster.url} alt="โปสเตอร์" className="size-full object-cover" />
        ) : (
          <ImagePlus aria-hidden size={24} />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" isDisabled={upload.status === "uploading"} onPress={() => input.current?.click()}>
            <Upload aria-hidden size={16} />
            {poster ? "เปลี่ยนโปสเตอร์" : "อัปโหลดโปสเตอร์"}
          </Button>
          {poster ? <Button size="sm" variant="ghost" onPress={onRemove}>ลบโปสเตอร์</Button> : null}
        </div>
        <p className="text-small text-text-muted">แนวตั้ง 4:5 · ไม่มีรูป = สีของหมวด + ชื่องาน · หลีกเลี่ยงภาพขวด / ฉลาก</p>
        <UploadStatus upload={upload} />
      </div>
    </div>
  );
}
