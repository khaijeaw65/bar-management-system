"use client";

import { Button } from "@heroui/react";

// P-12: while recipes are unsent the menu is already saved — Save gives way to a retry that resumes the run.
export function EditorActions({
  pending,
  unfinished,
  disabled,
  onCancel,
  onRetry,
}: Readonly<{ pending: boolean; unfinished: boolean; disabled: boolean; onCancel: () => void; onRetry: () => void }>) {
  return (
    <div className="sticky bottom-0 flex justify-end gap-2 bg-surface-overlay py-3">
      <Button variant="secondary" onPress={onCancel}>
        ยกเลิก
      </Button>
      {unfinished ? (
        <Button isPending={pending} onPress={onRetry}>
          ลองอีกครั้ง
        </Button>
      ) : (
        <Button type="submit" isPending={pending} isDisabled={disabled}>
          บันทึก
        </Button>
      )}
    </div>
  );
}
