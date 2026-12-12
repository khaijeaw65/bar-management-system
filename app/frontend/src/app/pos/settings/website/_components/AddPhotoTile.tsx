"use client";

import { Button, Spinner } from "@heroui/react";
import { Plus } from "lucide-react";
import { useRef } from "react";

export function AddPhotoTile({ busy, onPick }: Readonly<{ busy: boolean; onPick: (file: File) => void }>) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex aspect-4/3 items-center justify-center rounded-card border border-dashed border-line-strong">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="เลือกไฟล์รูปแกลเลอรี"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file);
          event.target.value = "";
        }}
      />
      {busy ? (
        <Spinner aria-label="กำลังเพิ่มรูป" />
      ) : (
        <Button variant="ghost" onPress={() => input.current?.click()}>
          <Plus size={16} aria-hidden />
          เพิ่มรูป
        </Button>
      )}
    </div>
  );
}
