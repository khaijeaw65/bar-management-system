"use client";

import { Button } from "@heroui/react";
import { Camera, ImageOff } from "lucide-react";
import { useRef } from "react";
import type { ReceiptFormState } from "../../_hooks/useReceiptForm";

// P-10: optional photo — empty / uploading / thumbnail + เปลี่ยนรูป / error (save still allowed, photoKey null).
export function ReceiptPhoto({ photo, disabled }: Readonly<{ photo: ReceiptFormState["photo"]; disabled: boolean }>) {
  const input = useRef<HTMLInputElement>(null);
  const failed = photo.state.status === "error";
  const uploading = photo.state.status === "uploading";
  const choose = () => input.current?.click();

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label text-text-muted">รูปใบส่งของ / ใบเสร็จ (ไม่บังคับ)</span>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="เลือกรูปใบเสร็จ"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void photo.pick(file);
          event.target.value = "";
        }}
      />
      {photo.preview && !failed ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not optimisable */}
          <img src={photo.preview} alt="รูปใบเสร็จ" className="size-16 rounded-lg object-cover" />
          <Button variant="ghost" size="sm" isDisabled={disabled || uploading} onPress={choose}>เปลี่ยนรูป</Button>
        </div>
      ) : (
        <Button variant="secondary" isDisabled={disabled || uploading} onPress={choose} className={failed ? "border-danger-border text-text-danger" : undefined}>
          {failed ? <ImageOff aria-hidden size={18} /> : <Camera aria-hidden size={18} />}
          {uploading ? "กำลังอัปโหลด…" : failed ? "เลือกรูปใหม่" : "แนบรูปใบเสร็จ (ไม่บังคับ)"}
        </Button>
      )}
      {failed ? <p role="alert" className="text-small text-text-danger">อัปโหลดรูปไม่สำเร็จ · บันทึกได้โดยไม่มีรูป</p> : null}
    </div>
  );
}
